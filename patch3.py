import re
def sub(path, a, b, n=1):
    s=open(path,encoding='utf8').read(); assert s.count(a)==n,(path,a[:50],s.count(a)); open(path,'w',encoding='utf8').write(s.replace(a,b))
sub('src/main.ts',"const winAmount = (amount: number) => n(amount) + '.00';","const winAmount = (amount: number) => n(amount);")
sub('tests/guest.spec.ts',"'data-amount', '50.00'","'data-amount', '50'")
c=open('src/cabinet.ts',encoding='utf8').read()
i=c.index("    if (!celebrationImage && scatter) {"); j=c.index("    if (!celebrationImage) {\n      const image")
new=r"""    if (!celebrationImage && scatter) {
      const image = document.createElement('canvas');
      const w = 288;
      const h = 104;
      image.width = w * 2;
      image.height = h * 2;
      const context = image.getContext('2d')!;
      context.scale(2, 2);
      const fill = context.createLinearGradient(0, 8, 0, h - 8);
      fill.addColorStop(0, '#5b2a92');
      fill.addColorStop(1, '#190b36');
      rounded({ x: 8, y: 8, w: w - 16, h: h - 16 }, 16, context);
      context.shadowColor = '#ffd36b';
      context.shadowBlur = 14;
      context.fillStyle = fill;
      context.fill();
      context.shadowBlur = 0;
      const rim = context.createLinearGradient(0, 8, 0, h - 8);
      rim.addColorStop(0, '#fff0b8');
      rim.addColorStop(1, '#c88a24');
      context.strokeStyle = rim;
      context.lineWidth = 2.5;
      context.stroke();
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = '#ffe9a8';
      context.font = '800 12px Inter, sans-serif';
      context.fillText(celebration.title.toUpperCase(), w / 2, 27, w - 50);
      const gold = context.createLinearGradient(0, 38, 0, 70);
      gold.addColorStop(0, '#fffbe0');
      gold.addColorStop(1, '#ffc94a');
      context.save();
      context.shadowColor = 'rgba(20,6,40,.8)';
      context.shadowBlur = 6;
      context.shadowOffsetY = 2;
      context.fillStyle = gold;
      context.font = '900 32px Inter, sans-serif';
      context.fillText(celebration.amount, w / 2, 54, w - 46);
      context.restore();
      context.fillStyle = '#f1e9ff';
      context.font = '700 12px Inter, sans-serif';
      context.fillText(celebration.detail, w / 2, 80, w - 46);
      celebrationImage = image;
    }
"""
c=c[:i]+new+c[j:]
a="""    return {
      image: celebrationImage,
      bounds: { x: reels.x + (reels.w - w) / 2, y: reels.y + (reels.h - h) / 2, w, h },
      opacity: state.reduced ? 1 : Math.min(1, .2 + entrance, (1 - progress) * 8),"""
assert c.count(a)==1
b="""    // Scatter banner sits over the logo so the Prisms that paid stay visible.
    const centerY = scatter ? Math.max(h / 2 + 4, title.y + title.h * .62) : reels.y + reels.h / 2;
    return {
      image: celebrationImage,
      bounds: { x: reels.x + (reels.w - w) / 2, y: centerY - h / 2, w, h },
      opacity: state.reduced ? 1 : Math.min(1, .2 + entrance, (1 - progress) * 8),"""
c=c.replace(a,b)
open('src/cabinet.ts','w',encoding='utf8').write(c)
sub('src/motion-pilot.ts',"  const badge = document.createElement('div');\n  badge.textContent = 'Motion pilot preview. Add ?pilot=off to compare.';","  const notice = document.createElement('div');\n  notice.textContent = 'Motion pilot preview. Add ?pilot=off to compare.';")
