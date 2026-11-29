import { readFileSync, writeFileSync } from 'node:fs';
const [root,k,n]=process.argv.slice(2);const { MeshoptSimplifier: S } = await import(root + '/node_modules/meshoptimizer/meshopt_simplifier.js'); await S.ready;
const ab=(f)=>{const b=readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
const v=new Float32Array(ab(`sp_${k}_v.bin`)),f=new Uint32Array(ab(`sp_${k}_f.bin`)),nr=new Float32Array(ab(`sp_${k}_n.bin`));
const [o,e]=S.simplifyWithAttributes(f,v,3,nr,3,[.25,.25,.25],null,+n*3,.05,['LockBorder','Regularize']);console.log(k,o.length/3,e);writeFileSync(`sp_${k}_o.bin`,Buffer.from(o.buffer,o.byteOffset,o.byteLength));
