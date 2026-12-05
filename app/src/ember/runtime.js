import 'pixi.js/unsafe-eval';
import { Container, Filter, GlProgram, ImageSource, Sprite, Spritesheet, Texture, UniformGroup, defaultFilterVert } from 'pixi.js';
import fragment from './halo.frag';

const presets = {
  low: { particles: 16, instances: 8, cache: 4, filter: false },
  medium: { particles: 40, instances: 12, cache: 5, filter: true },
  high: { particles: 100, instances: 16, cache: 7, filter: true },
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

async function loadTexture(url) {
  const image = new Image();
  image.src = url.href;
  await image.decode();
  return new Texture({ source: new ImageSource({ resource: image, scaleMode: 'linear' }) });
}

function sequence(seed, count) {
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return Array.from({ length: count }, () => {
    const angle = next() * Math.PI * 2;
    const speed = .12 + next() * .40;
    return {
      x: Math.cos(angle) * speed,
      y: Math.sin(angle) * speed,
      angle,
      scale: .012 + next() * .021,
      delay: next() * .26,
      spin: (next() - .5) * 7,
    };
  });
}

function particleName(id) {
  if (id.includes('smoke')) return 'vapor';
  if (id.includes('crystal')) return 'shard';
  if (id.includes('trail') || id.includes('sweep')) return 'streak';
  if (id.includes('fire') || id.includes('gold')) return 'ember';
  return 'spark';
}

function colorValue(value) {
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return parseInt(value.slice(1), 16);
  if (Number.isInteger(value) && value >= 0 && value <= 0xffffff) return value;
  throw new Error('Use a six-digit RGB color');
}

function numberOption(value, fallback, min, max) {
  return Number.isFinite(value) ? clamp(value,min,max) : fallback;
}

/** The host owns the Pixi application and calls tick(deltaMs) once per frame. */
export async function createEffectRuntime(root, {
  assetBase = new URL('.', document.baseURI), quality = 'medium', reducedMotion = false,
  readJson = async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Unable to load ' + url.pathname);
    return response.json();
  },
  imageUrl = url => url,
} = {}) {
  const base = new URL(assetBase, document.baseURI);
  const manifest = await readJson(new URL('effects/manifest.json', base));
  const specs = new Map(manifest.map(spec => [spec.id, spec]));
  const cache = new Map();
  const pending = new Map();
  const particles = new Map();
  const particlePending = new Map();
  const active = new Map();
  const pooled = [];
  let level = presets[quality] ?? presets.medium;
  let disposed = false;
  let serial = 0;
  let epoch = 0;

  function trim(protectedId) {
    for (const [id, sheet] of cache) {
      if (cache.size <= level.cache) break;
      if (id === protectedId || [...active.values()].some(instance => instance.spec.id === id)) continue;
      cache.delete(id);
      sheet.destroy(true);
    }
  }

  async function loadAtlas(id) {
    if (disposed) throw new Error('Effect runtime is disposed');
    const spec = specs.get(id);
    if (!spec) throw new Error('Unknown effect ' + id);
    if (cache.has(id)) {
      const sheet = cache.get(id);
      cache.delete(id);
      cache.set(id, sheet);
      return sheet;
    }
    if (!pending.has(id)) {
      const promise = (async () => {
        const url = new URL(spec.atlas, base);
        const descriptor = await readJson(url);
        const texture = await loadTexture(imageUrl(new URL(descriptor.meta.image, url)));
        const sheet = new Spritesheet(texture, descriptor);
        try {
          await sheet.parse();
          if (disposed) throw new Error('Effect runtime is disposed');
          cache.set(id, sheet);
          return sheet;
        } catch (error) {
          sheet.destroy(true);
          throw error;
        }
      })().finally(() => pending.delete(id));
      pending.set(id, promise);
    }
    return pending.get(id);
  }

  async function loadParticle(name) {
    if (particles.has(name)) return particles.get(name);
    if (!particlePending.has(name)) {
      const promise = loadTexture(imageUrl(new URL('particles/' + name + '.webp', base))).then(texture => {
        if (disposed) {
          texture.destroy(true);
          throw new Error('Effect runtime is disposed');
        }
        particles.set(name, texture);
        return texture;
      }).finally(() => particlePending.delete(name));
      particlePending.set(name, promise);
    }
    return particlePending.get(name);
  }

  function recycle(sprite) {
    sprite.removeFromParent();
    sprite.texture = Texture.EMPTY;
    if (pooled.length < 120) pooled.push(sprite);
    else sprite.destroy();
  }

  function stopEffect(instanceId) {
    const item = active.get(instanceId);
    if (!item) return false;
    active.delete(instanceId);
    item.art.filters = null;
    item.halo?.destroy();
    for (const particle of item.particles) recycle(particle);
    item.node.destroy({ children: true });
    trim();
    return true;
  }

  function paint(item) {
    const opt = item.options;
    const t = clamp(item.elapsed / opt.duration, 0, 1);
    const tint = colorValue(opt.color);
    const visualProgress = reducedMotion && !opt.manual ? .34 : t;
    const index = Math.min(item.frames.length - 1, Math.floor(visualProgress * item.frames.length));
    if (item.art.texture !== item.frames[index]) item.art.texture = item.frames[index];
    // The baked palette is already present. Preserve it exactly unless the user changes color.
    const recolored = tint !== colorValue(item.spec.color);
    item.art.setSize(opt.size, opt.size);
    const filtered = level.filter && (opt.glow > .03 || recolored) && !reducedMotion && t > 0 && t < 1;
    item.art.tint = recolored && !filtered ? tint : 0xffffff;
    if (filtered) {
      item.halo ??= new Filter({
        glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment }),
        resources: { haloUniforms: new UniformGroup({
          uGlow: { value: 0, type: 'f32' },
          uHalo: { value: new Float32Array(3), type: 'vec3<f32>' },
          uRecolor: { value: 0, type: 'f32' },
        }) },
        padding: 8,
        resolution: 1,
      });
      const uniforms = item.halo.resources.haloUniforms.uniforms;
      uniforms.uGlow = opt.glow;
      uniforms.uRecolor = recolored ? 1 : 0;
      uniforms.uHalo[0] = ((tint >> 16) & 255) / 255;
      uniforms.uHalo[1] = ((tint >> 8) & 255) / 255;
      uniforms.uHalo[2] = (tint & 255) / 255;
      if (item.art.filters?.[0] !== item.halo) item.art.filters = [item.halo];
    } else if (item.art.filters?.length) item.art.filters = null;
    const count = reducedMotion ? 0 : Math.min(level.particles, opt.particles);
    while (item.particles.length > count) recycle(item.particles.pop());
    while (item.particles.length < count) {
      const particle = pooled.pop() ?? new Sprite();
      particle.anchor.set(.5);
      particle.texture = item.particleTexture;
      particle.blendMode = item.spec.blend === 'normal' && item.particleKey === 'vapor' ? 'normal' : 'add';
      item.node.addChild(particle);
      item.particles.push(particle);
    }
    item.visible = 0;
    item.particles.forEach((particle, i) => {
      const motion = item.paths[i];
      const life = (t - motion.delay) / (1 - motion.delay);
      particle.visible = life > 0 && life < 1;
      if (!particle.visible) return;
      item.visible++;
      const distance = 1 - (1 - life) ** 1.6;
      particle.position.set(motion.x * distance * opt.size,
        (motion.y * distance + opt.gravity * life * life * .22) * opt.size);
      particle.rotation = motion.angle + motion.spin * life;
      const size = motion.scale * opt.size * (1 + .6 * life);
      particle.setSize(size, size);
      particle.alpha = Math.min(1, life * 12) * (1 - life) ** 1.6 * .8;
      particle.tint = tint;
    });
  }

  async function preloadEffects(ids) {
    for (const id of ids) {
      await Promise.all([loadAtlas(id),loadParticle(particleName(id))]);
      trim(id);
    }
  }

  async function playEffect(effectId, position, options = {}) {
    const requestEpoch = epoch;
    const particleKey = particleName(effectId);
    const [sheet, particleTexture] = await Promise.all([loadAtlas(effectId),loadParticle(particleKey)]);
    if (disposed) throw new Error('Effect runtime is disposed');
    if (requestEpoch !== epoch) throw new DOMException('Pending effects were cleared','AbortError');
    const spec = specs.get(effectId);
    const settings = {
      duration: numberOption(options.duration, spec.duration, .25, 4),
      size: numberOption(options.size, spec.width, 16, 768),
      particles: Math.round(numberOption(options.particles,spec.particles,0,100)),
      speed: numberOption(options.speed,1,.1,4),
      glow: numberOption(options.glow,.4,0,2.5),
      gravity: numberOption(options.gravity,0,-2,2),
      color: options.color ?? spec.color,
      seed: numberOption(options.seed,spec.seed,0,4294967295),
      manual: options.manual === true,
      loop: options.loop === true,
    };
    colorValue(settings.color);
    const node = new Container();
    const art = new Sprite();
    art.anchor.set(.5);
    art.blendMode = spec.blend;
    node.addChild(art);
    node.position.set(position.x, position.y);
    root.addChild(node);
    const item = { node,art,spec,frames:sheet.animations[effectId],particleKey,particleTexture,options:settings,
      elapsed:0, particles:[], paths:sequence(settings.seed,100), visible:0 };
    const id = 'fx-' + ++serial;
    active.set(id, item);
    if (active.size > level.instances) stopEffect(active.keys().next().value);
    paint(item);
    trim(effectId);
    return id;
  }

  function clearEffects() {
    epoch++;
    for (const id of active.keys()) stopEffect(id);
  }

  return {
    manifest,
    preloadEffects,
    playEffect,
    stopEffect,
    clearEffects,
    setQuality(value) {
      if (!presets[value]) throw new Error('Unknown quality ' + value);
      level = presets[value];
      while (active.size > level.instances) stopEffect(active.keys().next().value);
      for (const item of active.values()) paint(item);
      trim();
    },
    setReducedMotion(value) {
      reducedMotion = Boolean(value);
      for (const item of active.values()) paint(item);
    },
    seekEffect(id, progress) {
      const item = active.get(id);
      if (!item) return;
      item.elapsed = clamp(progress,0,1) * item.options.duration;
      paint(item);
    },
    updateEffect(id, options) {
      const item = active.get(id);
      if (!item) return;
      const progress = item.elapsed / item.options.duration;
      for (const [key, min, max] of [['duration',.25,4],['size',16,768],['particles',0,100],
          ['speed',.1,4],['glow',0,2.5],['gravity',-2,2]]) {
        item.options[key] = numberOption(options[key],item.options[key],min,max);
      }
      item.options.particles = Math.round(item.options.particles);
      if (options.color !== undefined) {
        colorValue(options.color);
        item.options.color = options.color;
      }
      if (options.position) item.node.position.copyFrom(options.position);
      item.elapsed = progress * item.options.duration;
      paint(item);
    },
    tick(deltaMs) {
      if (!Number.isFinite(deltaMs) || deltaMs < 0) return;
      for (const [id,item] of active) {
        if (item.options.manual) continue;
        item.elapsed += deltaMs * item.options.speed / 1000;
        const duration = reducedMotion ? Math.min(item.options.duration,.25) : item.options.duration;
        if (item.elapsed >= duration) {
          if (!item.options.loop || reducedMotion) { stopEffect(id); continue; }
          item.elapsed %= duration;
        }
        paint(item);
      }
    },
    stats() {
      return { active:active.size, particles:[...active.values()].reduce((n,item)=>n+item.visible,0), atlases:cache.size };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearEffects();
      for (const sheet of cache.values()) sheet.destroy(true);
      for (const texture of particles.values()) texture.destroy(true);
      for (const sprite of pooled) sprite.destroy();
      cache.clear();
      particles.clear();
      pooled.length = 0;
    },
  };
}
