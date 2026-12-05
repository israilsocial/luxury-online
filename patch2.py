m=open('src/main.ts',encoding='utf8').read()
def rep(s,a,b,n=1):
    assert s.count(a)==n,(a,s.count(a)); return s.replace(a,b)
m=rep(m,"<section class=\"game${timeless ? ' game-timeless' : ''}\" data-spinning","<section class=\"game${timeless ? ' game-timeless' : ''}\"${timeless && bonus ? ' data-free-spins' : ''} data-spinning")
m=rep(m,"<button class=\"gold spin\" data-action=\"spin\" ","<button class=\"gold spin\" data-action=\"spin\"${bonus ? ' data-free' : ''} ")
old="""    <div class="info-bar">"""
new="""    ${bonus ? `<div class="free-hud" aria-hidden="true"><small>${lastPrismAward ? `${lastPrismAward.name} Bonus · +${n(lastPrismAward.payout)}` : 'Prism Bonus'}</small><strong>${bonus.remaining} free ${bonus.remaining === 1 ? 'spin' : 'spins'} left</strong></div>` : ''}
    <div class="info-bar">"""
m=rep(m,old,new)
m=rep(m,"""<p class="prism-status" role="status">""","""<p class="prism-status${timeless ? ' visually-hidden' : ''}" role="status">""")
open('src/main.ts','w',encoding='utf8').write(m)

c=open('src/cabinet.ts',encoding='utf8').read()
c=rep(c,"layout.querySelectorAll<HTMLElement>('button, a, .win-record')","layout.querySelectorAll<HTMLElement>('button, a, .win-record, .free-hud')")
c=rep(c,"""        if (node.classList.contains('spin')) {
          return [{ node, box: bounds, colors: ['#ff701f', '#fb5b14', '#eb4d0d'], border: '#ff8c41' }];""","""        if (node.classList.contains('free-hud')) {
          return [{ node, box: bounds, colors: ['#5a2a92', '#2a1050'], border: '#f1c15e' }];
        }
        if (node.classList.contains('spin')) {
          const free = node.hasAttribute('data-free');
          return [{ node, box: bounds, colors: free ? ['#b073ff', '#8244e8', '#5b29b9'] : ['#ff701f', '#fb5b14', '#eb4d0d'], border: free ? '#f6cf72' : '#ff8c41' }];""")
# scatter popup redesign
old_start="    if (!celebrationImage) {\n      const image = document.createElement('canvas');"
assert old_start in c
new_scatter=r"""    if (!celebrationImage && scatter) {
      const image = document.createElement('canvas');
      const w = 288;
      const h = 150;
      image.width = w * 2;
      image.height = h * 2;
      const context = image.getContext('2d')!;
      context.scale(2, 2);
      const fill = context.createLinearGradient(0, 12, 0, h - 12);
      fill.addColorStop(0, '#5b2a92');
      fill.addColorStop(1, '#190b36');
      rounded({ x: 12, y: 12, w: w - 24, h: h - 24 }, 18, context);
      context.shadowColor = '#ffd36b';
      context.shadowBlur = 16;
      context.fillStyle = fill;
      context.fill();
      context.shadowBlur = 0;
      const rim = context.createLinearGradient(0, 12, 0, h - 12);
      rim.addColorStop(0, '#fff0b8');
      rim.addColorStop(1, '#c88a24');
      context.strokeStyle = rim;
      context.lineWidth = 2.5;
      context.stroke();
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = '#ffe9a8';
      context.font = '800 13px Inter, sans-serif';
      context.fillText(celebration.title.toUpperCase(), w / 2, 40, w - 60);
      const gold = context.createLinearGradient(0, 56, 0, 92);
      gold.addColorStop(0, '#fffbe0');
      gold.addColorStop(1, '#ffc94a');
      context.save();
      context.shadowColor = 'rgba(20,6,40,.8)';
      context.shadowBlur = 6;
      context.shadowOffsetY = 2;
      context.fillStyle = gold;
      context.font = '900 36px Inter, sans-serif';
      context.fillText(celebration.amount, w / 2, 74, w - 50);
      context.restore();
      context.strokeStyle = 'rgba(255,225,139,.45)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(54, 100);
      context.lineTo(w - 54, 100);
      context.stroke();
      context.fillStyle = '#ffe18b';
      for (const x of [54, w - 54]) {
        context.beginPath();
        context.moveTo(x, 96);
        context.lineTo(x + 4, 100);
        context.lineTo(x, 104);
        context.lineTo(x - 4, 100);
        context.fill();
      }
      context.fillStyle = '#f1e9ff';
      context.font = '700 14px Inter, sans-serif';
      context.fillText(celebration.detail, w / 2, 118, w - 50);
      celebrationImage = image;
    }
"""
c=c.replace(old_start,new_scatter+old_start,1)
open('src/cabinet.ts','w',encoding='utf8').write(c)
print('ok')
