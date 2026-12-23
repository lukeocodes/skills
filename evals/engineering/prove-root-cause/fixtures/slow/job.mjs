// Nightly report job. Loads rows, builds a report, prints the size.
function loadRows() {
  // Stands in for the database query.
  return Array.from({ length: 30000 }, (_, i) => ({ id: i, amount: i % 97, region: ["eu", "us", "apac"][i % 3] }));
}

function buildReport(rows) {
  let out = "";
  for (const row of rows) {
    const seen = rows.filter((r) => r.region === row.region && r.id <= row.id);
    out += `${row.id},${row.region},${seen.reduce((s, r) => s + r.amount, 0)}\n`;
  }
  return out;
}

const rows = loadRows();
const report = buildReport(rows);
console.log(`report: ${report.length} bytes`);
