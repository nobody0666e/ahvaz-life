const { app, BrowserWindow } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const mime = {".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".glb":"model/gltf-binary",".gltf":"model/gltf+json"};
let server;
function startServer() {
  server = http.createServer((req,res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname); } catch { res.writeHead(400).end(); return; }
    const target = pathname === "/" ? path.join(root,"index.html") : path.resolve(root, "." + pathname);
    if (!target.startsWith(root + path.sep) && target !== path.join(root,"index.html")) { res.writeHead(403).end(); return; }
    fs.stat(target, (err, stat) => {
      const file = err || stat.isDirectory() ? path.join(target,"index.html") : target;
      fs.readFile(file, (readErr, data) => {
        if (readErr) { res.writeHead(404).end("Not found"); return; }
        res.writeHead(200, {"Content-Type":mime[path.extname(file)] || "application/octet-stream","Cache-Control":"no-store"});
        res.end(data);
      });
    });
  });
  return new Promise(resolve => server.listen(0,"127.0.0.1",() => resolve(server.address().port)));
}
async function createWindow() {
  const port = await startServer();
  const win = new BrowserWindow({width:1440,height:900,minWidth:900,minHeight:600,backgroundColor:"#101c29",webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.loadURL("http://127.0.0.1:"+port+"/index.html");
}
app.whenReady().then(createWindow);
app.on("window-all-closed",()=>{if(server)server.close();if(process.platform!=="darwin")app.quit();});
app.on("activate",()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});
