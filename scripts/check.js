const fs = require('node:fs');
const vm = require('node:vm');
for (const path of ['src/progression.js','src/save-store.js','src/game.js', ...fs.existsSync('src/ui.js') ? ['src/ui.js'] : []]) {
  new vm.Script(fs.readFileSync(path,'utf8'),{filename:path});
  console.log(path + ': syntax OK');
}
