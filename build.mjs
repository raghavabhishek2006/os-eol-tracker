// Fetches the full "os" category from endoflife.date (v1 API) and bakes a
// single compact data.json the static site loads. Run: `node build.mjs`.
import { writeFile, mkdir } from "node:fs/promises";

const API = "https://endoflife.date/api/v1";
const OUT = new URL("./public/data.json", import.meta.url);
const CONCURRENCY = 8;

async function getJSON(url, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (i === tries) throw new Error(`${url} -> ${err.message}`);
      await new Promise((r) => setTimeout(r, 400 * i));
    }
  }
}

// Run async mapper over items with a fixed concurrency pool.
async function pool(items, limit, mapper) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await mapper(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

function slimRelease(r) {
  return {
    name: r.name,
    label: r.label ?? r.name,
    codename: r.codename ?? null,
    releaseDate: r.releaseDate ?? null,
    isLts: !!r.isLts,
    eoasFrom: r.eoasFrom ?? null, // end of active support
    eolFrom: r.eolFrom ?? null, // end of life / end of security
    eoesFrom: r.eoesFrom ?? null, // end of extended security
    isMaintained: !!r.isMaintained,
    latest: r.latest ? { name: r.latest.name, date: r.latest.date, link: r.latest.link ?? null } : null,
  };
}

async function main() {
  console.log("Fetching OS category list…");
  const cat = await getJSON(`${API}/categories/os`);
  const list = cat.result ?? [];
  console.log(`  ${list.length} OS products found.`);

  const products = await pool(list, CONCURRENCY, async (p) => {
    try {
      const d = (await getJSON(`${API}/products/${p.name}`)).result;
      process.stdout.write(".");
      return {
        name: d.name,
        label: d.label ?? p.label ?? d.name,
        aliases: d.aliases ?? [],
        tags: (d.tags ?? []).filter((t) => t !== "os"),
        icon: d.links?.icon ?? null,
        html: d.links?.html ?? `https://endoflife.date/${d.name}`,
        releasePolicy: d.links?.releasePolicy ?? null,
        releases: (d.releases ?? []).map(slimRelease),
      };
    } catch (err) {
      console.warn(`\n  ! skipped ${p.name}: ${err.message}`);
      return null;
    }
  });

  const clean = products.filter(Boolean).sort((a, b) => a.label.localeCompare(b.label));
  const payload = {
    generatedAt: new Date().toISOString(),
    source: "https://endoflife.date",
    count: clean.length,
    products: clean,
  };

  await mkdir(new URL("./public/", import.meta.url), { recursive: true });
  await writeFile(OUT, JSON.stringify(payload));
  console.log(`\nWrote ${clean.length} products to public/data.json`);
}

main().catch((err) => {
  console.error("\nBuild failed:", err);
  process.exit(1);
});
