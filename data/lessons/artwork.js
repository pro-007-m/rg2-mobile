/* TwistForge navigation artwork. Geometry and colours are local to the application.
   Render as an image so the same SVG works in a small search result and on a high-DPI screen. */
(() => {
  'use strict';
  if(globalThis.TwistForgeArt)return;
  const swatches={
    W:['#fff9e9','#ffdfb6'], G:['#abdca1','#68ae76'], g:['#7cc596','#398561'], h:['#49986f','#215438'],
    B:['#a4c0ff','#698beb'], b:['#799af3','#415fc9'], c:['#4e70db','#283e9c'],
    Y:['#fff69c','#ffbe32'], R:['#ff9792','#e53f54'], O:['#ffcd81','#ff8138'],
    T:['#93eddb','#23bfa4'], P:['#dcc4ff','#956add'], S:['#e4edf3','#93a8c2'],
    N:['#536680','#283856'], D:['#9fabbb','#697b94'], K:['#354458','#162034'],
    // Flat family for instructional diagrams. Each symbol is one physical sticker.
    w:['#ffffff','#ebeff7'], y:['#ffef4e','#ffda00'], r:['#ff5962','#e52032'],
    o:['#ffac49','#ff7900'], u:['#3be283','#04bb60'], v:['#569cff','#1767ed'], a:['#77859b','#52627b']
  };
  const artCache=new Map();
  const url=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg).replace(/'/g,'%27');
  const paint=c=>'url(#p'+c+')';
  const fixed=x=>Number(x.toFixed(3));
  const path=(d,c,attr='')=>`<path d="${d}" fill="${c}" ${attr}/>`;
  const line=(d,c='#fff9ee',width=4)=>path(d,'none',`stroke="${c}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);
  const circle=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const shape=(d,c,thickness=2)=>path(d,paint(c),`stroke="#233044" stroke-width="${thickness}" stroke-linejoin="round"`);
  const group=(body,t)=>`<g transform="${t}">${body}</g>`;
  const rect=(x,y,w,h,r,c,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" ${extra}/>`;
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  function render(key,make){
    if(artCache.has(key))return artCache.get(key);
    const body=make();
    const colours=new Set([...body.matchAll(/url\(#p([a-z])\)/gi)].map(m=>m[1]));
    const defs=[...colours].map(c=>{
      const [bright,shade]=swatches[c];
      return `<linearGradient id="p${c}" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="${bright}"/><stop offset="1" stop-color="${shade}"/></linearGradient>`;
    }).join('');
    const image=url(`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 128 128"><defs>${defs}</defs>${body}</svg>`);
    artCache.set(key,image);
    return image;
  }

  // Local coordinates on a face are in [0,100]. Corners run clockwise
  // from the rear on U and from the upper left on each visible side.
  function plane(origin,across,down,body){
    const vector=[(across[0]-origin[0])/100,(across[1]-origin[1])/100,
      (down[0]-origin[0])/100,(down[1]-origin[1])/100,...origin];
    return group(body,'matrix('+vector.map(fixed).join(' ')+')');
  }
  function face(cols,rows,colours,style=''){
    const dx=100/cols,dy=100/rows;
    const corner=Math.min(dx,dy)*.145;
    let tiles=rect(0,0,100,100,corner*.85,'#243146');
    if(style==='skewb'||style==='ivy'||style==='redi'||style==='clover'){
      const diamond=style==='ivy'?'M2 97 Q2 5 97 2 Q97 96 2 97Z':style==='clover'?'M50 4 Q58 42 96 50 Q58 58 50 96 Q42 58 4 50 Q42 42 50 4Z':'M50 2L98 50L50 98L2 50Z';
      const alt=style==='redi';
      return tiles+rect(1,1,98,98,4,paint(colours[0]))+
        shape(diamond,colours[1]||colours[0],3.1)+(alt?line('M0 0L100 100M100 0L0 100','#213040',2.6):'');
    }
    const mirror=style==='mirror';
    const edges=mirror?[0,21,54,100]:null;
    const inset=Math.min(dx,dy)*.027;
    for(let i=0;i<rows*cols;i++){
      const row=Math.floor(i/cols),col=i%cols;
      const x=mirror?edges[col]:col*dx,y=mirror?edges[row]:row*dy;
      const w=mirror?edges[col+1]-x:dx,h=mirror?edges[row+1]-y:dy;
      const colour=colours[i%colours.length];
      const px=fixed(x+inset),py=fixed(y+inset),width=fixed(w-2*inset),height=fixed(h-2*inset);
      tiles+=rect(px,py,width,height,fixed(corner),paint(colour));
      if(cols<=4)tiles+=line(`M${fixed(px+1)} ${fixed(py+corner+1)} Q${fixed(px+1)} ${fixed(py+1)} ${fixed(px+corner+1)} ${fixed(py+1)} h${fixed(width-corner*2-2)}`,'#ffffff70',1.45);
      if(style==='sudoku')tiles+=`<text text-anchor="middle" x="${x+dx/2}" y="${y+dy*.76}" font-family="Arial,sans-serif" font-weight="700" font-size="24" fill="#233044">${[6,1,8,7,5,3,2,9,4][i]}</text>`;
    }
    return tiles;
  }

  const palette=(n,keys)=>repeat(n,i=>keys[Math.round(i*(keys.length-1)/Math.max(1,n-1))].repeat(n));
  const standard=n=>['W',palette(n,'Ggh'),palette(n,'Bbc')];
  function cube({n=3,faces=standard(n),height=n,style='',twist=0,topMark='',extra=''}={}){
    const topY=height===n?5:5+(n-height)*8;
    const h=height===n?59:59*height/n;
    const axis=(row,deg=0)=>{
      const theta=deg*Math.PI/180;
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>{
        const u=x*Math.cos(theta)-y*Math.sin(theta),v=x*Math.sin(theta)+y*Math.cos(theta);
        return [64+(u-v)*27.5,topY+(u+v+2)*15+row*h/height];
      });
    };
    function sides(first,last,angle,from,to){
      const f=axis(first,angle),b=axis(last,angle);
      const side=i=>face(n,last-first,faces[i].length===1?faces[i]:faces[i].slice(from*n,to*n),style);
      return plane(f[3],f[2],b[3],side(1))+plane(f[2],f[1],b[2],side(2));
    }
    const top=axis(0,twist);
    const outer=plane(top[0],top[1],top[3],face(n,n,faces[0],style)+topMark);
    if(!twist)return sides(0,height,0,0,height)+outer+extra;
    const join=axis(1);
    const body=plane(join[0],join[1],join[3],rect(0,0,100,100,4,'#2c3b50'))+sides(1,height,0,1,height);
    return group(body+sides(0,1,twist,0,1)+outer+extra,'translate(0 1) scale(1 .99)');
  }

  const band=shape('M6 57L21 48 27 68 6 80 10 69Z','b')+
    shape('M7 47Q31 54 64 72Q92 57 121 47L120 77Q118 95 92 101Q80 105 69 94Q64 89 59 94Q48 105 36 101Q10 93 8 77Z','N',2.5)+
    line('M12 52Q37 62 64 77Q91 62 116 52','#a9c7ff',2.4)+
    line('M25 73Q34 86 47 84M81 84Q94 86 103 73','#fff0d6',4.4);
  const star=shape('M90 65L99 80 117 83 104 96 106 114 90 106 74 114 76 96 63 83 81 80Z','Y',3);
  const scanner=line('M6 35V13H28 M100 13H122V35 M122 94V116H100 M28 116H6V94','#4ed2b2',6);
  const clock=rect(56,5,16,19,4,paint('N'))+rect(48,4,32,12,5,paint('S'))+
    group(rect(56,4,15,32,4,paint('O')),'rotate(42 64 71)')+
    circle(64,71,52,'#233047')+circle(64,71,49,paint('B'))+circle(64,71,41,'#233454')+
    circle(64,71,37,paint('W'))+repeat(12,i=>group(line('M64 38v4','#354768',3),'rotate('+30*i+' 64 71)'))+
    line('M64 48V71L83 82','#304885',6)+circle(64,71,6,paint('O'));
  const cross=['NYNYYYNYN','GGGggghhh','BBBbbbccc'];
  const mixed=['WYGWBRGWY','BRWGOYhRB','GGBRYcOYW'];
  const arrows=line('M21 21H43Q49 21 55 31L74 57Q80 65 88 65H108M95 53L108 65L95 77M23 65H39Q47 65 52 56L75 29Q81 21 90 21H108M95 10L108 21L95 33','#25354d',10)+
    line('M21 21H43Q49 21 55 31L74 57Q80 65 88 65H108M95 53L108 65L95 77M23 65H39Q47 65 52 56L75 29Q81 21 90 21H108M95 10L108 21L95 33','#ffe3aa',5);
  function pyramid(n=3){
    function side(colours){
      let out='';
      const s=100/n;
      for(let y=0;y<n;y++)for(let x=0;x<=y;x++){
        const a=x*s,b=y*s;
        out+=shape(`M${a} ${b}v${s}h${s}Z`,colours[y%colours.length],2.7);
        if(x<y)out+=shape(`M${a} ${b}h${s}v${s}Z`,colours[y%colours.length],2.7);
      }
      return out;
    }
    return plane([64,6],[122,32],[6,95],side('WGgh'))+plane([64,6],[6,32],[122,95],side('YBbc'));
  }
  function dodeca(){
    const ring=(x,y,r,offset=0)=>Array.from({length:5},(_,i)=>[fixed(x+r*Math.sin((i+offset)*Math.PI*2/5)),fixed(y-r*Math.cos((i+offset)*Math.PI*2/5))]);
    const pts=ring(64,64,37),outer=ring(64,64,60,.5);
    const pentagon=(points,c)=>shape('M'+points.map(pair=>pair.join(' ')).join('L')+'Z',c,2.4);
    const sections=['W','B','b','g','G'];
    const edges=pts.map(([x,y],i)=>[64+(x-64)*1.61,64+(y-64)*1.61]);
    return repeat(5,i=>{const j=(i+1)%5;return pentagon([pts[i],edges[i],outer[i],edges[j],pts[j]],sections[i])+
      line('M'+pts[i].join(' ')+'L'+outer[i].join(' '),'#27364a',2)})+
      pentagon(pts,'Y')+repeat(5,i=>line('M'+pts[i].join(' ')+'L64 64','#2b3c58',2))+pentagon(ring(64,64,17),'Y');
  }
  const drawCylinder=()=>repeat(3,i=>{
    const y=95-31*i;
    return shape(`M15 ${y-6}v-26H113v26C113 ${y+25} 15 ${y+25} 15 ${y-6}Z`,'bgG'[i])+
      line(`M40 ${y-17}v30M88 ${y-17}v30`,'#21324a',2)+
      `<ellipse cx="64" cy="${y-32}" rx="49" ry="20" fill="${paint('W')}" stroke="#243449" stroke-width="2"/>`;
  })+line('M26 14L83 49M45 6L102 39M26 39L83 6M45 49L102 14','#27354b',2);

  const gear=repeat(8,i=>group(rect(57,28,14,24,3,paint('N')),'rotate('+45*i+' 64 71)'))+
    circle(64,71,33,paint('N'))+circle(64,71,21,paint('S'))+circle(64,71,12,paint('B'));
  const skewbs={SKEWB:'skewb',IVY:'ivy',CLOVER:'clover',REDI:'redi',CONTAINER:'skewb',TW_SKEWB:'skewb'};
  const variant={
    MAIN3X3:()=>cube({twist:-19}), G2F:()=>cube({faces:cross}), BLIND:()=>cube({extra:band}),
    BLIND_4X4:()=>cube({n:4,extra:band}), BLIND_5X5:()=>cube({n:5,extra:band}), 'MAIN_2X2-4':()=>cube({n:2,extra:band}),
    MAIN_2X2:()=>cube({n:2,twist:-20}), BEGIN_2X2:()=>cube({n:2}), ADVANCED_2X2:()=>cube({n:2,twist:17}),
    ORTEGA:()=>cube({n:2,faces:['Y','GGhh','BBcc']}), CLL:()=>cube({n:2,faces:['YYWG','RYhh','YOcc']}),
    BLIND_NXN:()=>cube({n:6,extra:band}), SIZE_6:()=>cube({n:6}), SIZE_7:()=>cube({n:7}), BIG_MAIN:()=>cube({n:5,twist:-20}), BIG_CUBES:()=>cube({n:6,twist:19}),
    BEGIN_4X4:()=>cube({n:4}), YAU_4X4:()=>cube({n:4,faces:['WYYWWYYWWYYWWYYW','GGGGghhgggghhhhh','BBBBbccbbcbccccc']}),
    BEGIN_5X5:()=>cube({n:5}), CUB_3X3X2:()=>cube({height:2}), CUBOID_2X2X3:()=>group(cube({n:2,height:3,faces:['W','GGgghh','BBbbcc']}),'translate(11 6) scale(.83)'),
    MAIN_OTHER3X3:()=>cube({style:'mirror',faces:['W','S','B']}), MIRROR:()=>cube({style:'mirror',faces:['W','S','D']}),
    SUDOKU:()=>cube({style:'sudoku',faces:['W','G','B']}), GHOST:()=>cube({style:'mirror',faces:['W','S','D'],topMark:line('M10 0L73 100 M0 54L100 13','#253445',2)}),
    GEAR:()=>cube({faces:['W','g','b'],extra:gear}), CYLINDER:drawCylinder,
    FISHER:()=>cube({twist:32}), PRISMA:()=>pyramid(2), PYRAMORPHIX:()=>pyramid(3),
    AXIS:()=>cube({twist:-23,faces:['W','B','G'],topMark:line('M0 0L100 100M0 100L100 0','#233450',3)}),
    WINDMILL:()=>cube({twist:-29,faces:['W','g','O']}), TW_CUBE:()=>cube({twist:25,faces:['W','G','P']}),
    PENROSE:()=>cube({faces:['G','W','R']}), BRICK:()=>cube({faces:['W','G','b'],height:2,twist:-10}),
    MAIN_OTHER:dodeca, MAIN_PYRAMINX:()=>pyramid(3), PYRAMINX:()=>pyramid(3), KEYHOLE:()=>pyramid(3)+circle(64,76,10,'#223049')+path('M61 79L57 97H71L67 79Z','#223049'),
    PYRAMINX_4X4:()=>pyramid(4), MEGAMINX:dodeca, SQUARE:()=>cube({twist:-26,topMark:line('M0 0L100 100M0 100L100 0','#233450',3)}),
    SQ_STAR:()=>cube({twist:27,extra:star}), PENTACLE:()=>cube({faces:['W','G','B'],extra:group(star,'translate(-26 -22)')}),
    CROSS:()=>target('Cross'), ROUX:()=>cube({faces:['D','DDDggghhh','DDDDDbDDc']}),
    F2L:()=>target('F2L'), OLL:()=>cube({faces:['Y','NNNggghhh','NNNbbbccc']}),
    PLL:()=>cube({faces:['Y','GRGggghhh','BOBbbbccc']}), COLL:()=>cube({faces:['BYGYYYOYR','YGYggghhh','BYBbbbccc']}),
    'ROUX-2':()=>cube({faces:['YDYDYDYDY','GDBggghhh','RDObbbccc']}),
    'ROUX-3':()=>cube({faces:['YNYNNNYNY','GNGggghhh','BNBbbbccc']}),
    favorites:()=>cube({extra:star}), tools:()=>cube({faces:mixed,twist:-19}),
    timer:()=>clock, scramble:()=>cube({faces:mixed,extra:group(arrows,'translate(0 21)')}),
    pll:()=>cube({faces:['Y','GRGggghhh','BOBbbbccc'],twist:-14}),
    alphabet:()=>cube({faces:['W','G','B'],extra:`<text x="64" y="92" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="59" stroke="#1f2c46" stroke-width="7" paint-order="stroke" fill="#fff5df">А</text>`}),
    solver:()=>group(cube({n:3,twist:-12}),'translate(37 1) scale(.73)')+group(cube({n:2,faces:['Y','GGhh','BBcc']}),'translate(1 52) scale(.6)'),
    'blind-3x3':()=>cube({extra:band}),'cfop-solver':()=>group(cube({faces:mixed}),'translate(11 10) scale(.83)')+scanner,
    'virtual-puzzles':()=>group(cube({n:2}),'translate(0 0) scale(.81)')+group(pyramid(3),'translate(49 47) scale(.63)')
  };

  function cover(key){
    return render('cover-'+key,()=>{
      if(Object.hasOwn(variant,key))return variant[key]();
      if(/^SIZE_(?:[89]|[1-4][0-9]|50)$/.test(key))return cube({n:Number(key.slice(5))});
      const cut=key==='MAIN_SKEWB'?'skewb':skewbs[key];
      if(cut)return cube({n:2,style:cut,faces:({
        IVY:['WG','GB','BW'],CLOVER:['WY','GG','BB'],CONTAINER:['WW','OO','BB'],
        TW_SKEWB:['WO','GY','BR'],REDI:['WW','Gg','Bb']
      })[key]||['WY','Gg','Bb']});
      return cube();
    });
  }
  // The navigation page keeps its workshop artwork. Nested lessons use the
  // actual pose stored with each catalog entry, including in global results.
  const pocketHome={
    'MAIN_2X2-0':'BEGIN_2X2','MAIN_2X2-1':'ADVANCED_2X2','MAIN_2X2-2':'ORTEGA','MAIN_2X2-3':'CLL',
    'MAIN_2X2-4':'MAIN_2X2-4','MAIN_2X2-5':'BEGIN_2X2','MAIN_2X2-6':'ADVANCED_2X2','MAIN_2X2-7':'timer'
  };
  function pocketTile({id,pocketArt}){
    if(Object.hasOwn(pocketHome,id))return cover(pocketHome[id]);
    if(id==='P2_PRACTICE-1')return cover('timer');
    if(!/^[wruyova]{12}$/.test(pocketArt||''))return cover('MAIN_2X2');
    return render('pocket-'+id+'-'+pocketArt,()=>{
      const faces=pocketArt.match(/.{4}/g);
      let extra='';
      if(id==='P2_BASE-1'){
        const arc='M76 95 C65 63 107 37 108 66 M98 62 L108 69 L116 52';
        extra=line(arc,'#14223d',10)+line(arc,'#fff8df',5);
      }
      if(id==='P2_PRACTICE-2'||id==='P2_PRACTICE-3'){
        const letters=id.endsWith('-3')?'А':'R U';
        extra=rect(23,66,82,42,12,paint('N'),'stroke="#b6ceff" stroke-width="2"')+
          '<text x="64" y="97" font-family="Arial,sans-serif" font-weight="700" font-size="31" text-anchor="middle" fill="#fff9e9">'+letters+'</text>';
      }
      const body=cube({n:2,faces,extra});
      return id==='P2_PRACTICE-0'?group(body,'translate(11 10) scale(.83)')+scanner:body;
    });
  }
  function tile(item){
    if(item.nxn&&item.size)return cover('SIZE_'+item.size);
    if(item.nxn)return cover(item.phaseId==='BLIND_NXN'||item.target_phase==='BLIND_NXN'?'BLIND_NXN':'BIG_CUBES');
    if(item.five)return cover(item.target_phase||item.phaseId||'BEGIN_5X5');
    if(item.four)return cover(item.target_phase||item.phaseId||'BEGIN_4X4');
    if(item.pocket)return pocketTile(item);
    if(item.target_phase==='F2L_CASES')return target('F2L');
    if(item.tool)return cover(item.tool==='azbuka'?'alphabet':item.tool);
    const key=[item.id,item.target_phase,item.phaseId].find(id=>Object.hasOwn(variant,id)||Object.hasOwn(skewbs,id));
    return cover(key||'MAIN3X3');
  }
  // Diagram of the target, with irrelevant stickers muted. Cross is seen from
  // below, keeping the blue face in front and the red face on the right.
  const targets={
    Cross:['awawwwawa','avaavaaaa','araaraaaa'],
    F2L:['aaaayaaaa','aaavvvvvv','aaarrrrrr'],
    OLL:['y','aaavvvvvv','aaarrrrrr'],
    PLL:['y','v','r'],
    COLL:['y','vavvvvvvv','rarrrrrrr'],
    Roux:['a','aaavavvav','aaarrrrrr']
  };
  function target(stage){
    return render('target-'+stage,()=>{
      const body=cube({faces:targets[stage]});
      return stage==='Cross'?group(body,'translate(0 128) scale(1 -1)'):body;
    });
  }
  function position(state){
    const colors='wruyov';
    const faces=[0,18,9].map(start=>Array.from(state.slice(start,start+9),c=>colors[c]||'a').join(''));
    return render('state-'+faces.join(''),()=>cube({faces}));
  }
  globalThis.TwistForgeArt=Object.freeze({cover,tile,position,target});
})();
