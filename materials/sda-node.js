// Runs assets/sda-live.js headlessly in node (the same file the browser runs) and prints the canon JSON.
// Usage: node materials/sda-node.js > node.json | node materials/sda-node.js --rung <id> | --selftest
var fs = require("fs"), path = require("path");
global.window = {};
global.document = undefined;
eval(fs.readFileSync(path.join(__dirname, "..", "assets", "sda-sample.js"), "utf8"));
eval(fs.readFileSync(path.join(__dirname, "..", "assets", "sda-live.js"), "utf8"));
var E = window.SDA_ENGINE;
if (process.argv[2] === "--rung") {
  var s = E.run(process.argv[3]);
  console.log(JSON.stringify({ first: s.first, originRps: s.originRps, tasks: s.tasks, db: s.db, layers: s.layers, cost: s.cost }, null, 1));
} else if (process.argv[2] === "--selftest") {
  console.log(JSON.stringify({ clean: E.selfTest(null), nolittle: E.selfTest("nolittle"), nodeploy: E.selfTest("nodeploy") }));
} else {
  process.stdout.write(JSON.stringify(E.canon(), null, 1));
}
