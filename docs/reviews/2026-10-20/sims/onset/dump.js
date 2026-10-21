global.BA={charts:{}};const id=process.argv[2];require(__dirname+'/../../../../../charts/'+id+'.js');const c=BA.charts[id];
const out={bpm:c.bpm,offset:c.offset||0,deals:[],secs:[]};let bar=0;
for(const s of c.sections){out.secs.push([s.key,bar,s.bars]);for(let bi=0;bi<s.bars;bi++){for(const tr of s.tracks){const p=(s.deal||{})[tr];if(!p||!p.length)continue;for(const st of p[bi%p.length])out.deals.push([tr,(bar+bi)*16+st]);}}bar+=s.bars;}
out.totalSteps=bar*16;console.log(JSON.stringify(out));
