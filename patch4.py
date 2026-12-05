c=open('src/cabinet.ts',encoding='utf8').read()
i=c.index("    if (!celebrationImage && scatter) {"); j=c.index("    if (!celebrationImage) {\n      const image")
new=r"""    if (!celebrationImage && scatter) {
      const image = document.createElement('canvas');
      const w = 288;
      const h = 62;
      image.width = w * 2;
      image.height = h * 2;
      const context = image.getContext('2d')!;
      context.scale(2, 2);
      const fill = context.createLinearGradient(0, 4, 0, h - 4);
      fill.addColorStop(0, '#5b2a92');
      fill.addColorStop(1, '#1d0d3d');
      rounded({ x: 4, y: 4, w: w - 8, h: h - 8 }, 14, context);
      context.shadowColor = '#ffd36b';
      context.shadowBlur = 10;
      context.fillStyle = fill;
      context.fill();
      context.shadowBlur = 0;
      const rim = context.createLinearGradient(0, 4, 0, h - 4);
      rim.addColorStop(0, '#fff0b8');
      rim.addColorStop(1, '#c88a24');
      context.strokeStyle = rim;
      context.lineWidth = 2;
      context.stroke();
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = '#ffe9a8';
      context.font = '800 10.5px Inter, sans-serif';
      context.fillText(celebration.title.split(' ')[0].toUpperCase() + ' PRISM · ' + celebration.detail, w / 2, 17, w - 36);
      const gold = context.createLinearGradient(0, 24, 0, 48);
      gold.addColorStop(0, '#fffbe0');
      gold.addColorStop(1, '#ffc94a');
      context.save();
      context.shadowColor = 'rgba(20,6,40,.8)';
      context.shadowBlur = 5;
      context.shadowOffsetY = 2;
      context.fillStyle = gold;
      context.font = '900 26px Inter, sans-serif';
      context.fillText(celebration.amount, w / 2, 37, w - 40);
      context.restore();
      celebrationImage = image;
    }
"""
c=c[:i]+new+c[j:]
a="    const centerY = scatter ? Math.max(h / 2 + 4, title.y + title.h * .62) : reels.y + reels.h / 2;"
assert a in c
c=c.replace(a,"    const centerY = scatter ? reels.y + 4 - h / 2 : reels.y + reels.h / 2;")
c=c.replace("    // Scatter banner sits over the logo so the Prisms that paid stay visible.","    // Scatter banner sits in the strip above the reels, below the tier badges, so the Prisms stay visible.")
open('src/cabinet.ts','w',encoding='utf8').write(c)
