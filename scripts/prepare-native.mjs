import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const out = path.join(root,"www");
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out,{recursive:true});
for (const name of ["index.html","src","data"]) {
  const from = path.join(root,name);
  if (fs.existsSync(from)) fs.cpSync(from,path.join(out,name),{recursive:true});
}
console.log("Prepared local AHVAZ LIFE web assets in ./www");
