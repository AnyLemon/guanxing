// Optional browser checks. Running the site itself needs no packages.
const { chromium } = require('playwright');
const { standaloneFile } = require('./browser/support.cjs');
const checkEntry = require('./browser/entry.cjs');

const suites = {
  entry: async browser => {
    for (const file of ['index.html','dist/site/index.html',standaloneFile]) await checkEntry(browser,file);
  },
  touch: require('./browser/touch.cjs'),
  field: require('./browser/field.cjs'),
  bodies: require('./browser/bodies.cjs'),
  schedule: require('./browser/schedule.cjs'),
  week: require('./browser/week.cjs'),
  lunar: require('./browser/lunar.cjs'),
  picks: require('./browser/picks.cjs'),
  practice: require('./browser/practice.cjs'),
  share: require('./browser/share.cjs').checkSharing,
  ruler: require('./browser/ruler.cjs'),
  journal: require('./browser/journal.cjs'),
  upgrade: require('./browser/upgrade.cjs'),
  pages: require('./browser/pages.cjs')
};

async function main(names) {
  const available = Object.keys(suites);
  for (const name of names) {
    if (!Object.hasOwn(suites,name)) throw new Error('可用的测试分组为 '+available.join('、'));
  }
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    for (const name of names.length ? names : available) await suites[name](browser);
  } finally {
    await browser.close();
  }
}

main(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1 });
