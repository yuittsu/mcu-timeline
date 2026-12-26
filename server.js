
const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const catalogue = require("./catalogue.json");

const manifest = {
  id: "community.mcu.timeline",
  version: "2.2.0",
  name: "MCU Timeline",
  description: "Marvel movies and individual TV seasons in original release order.",
  resources: ["catalog", "meta"],
  types: ["other", "series"],
  catalogs: [
    {
      type: "other",
      id: "mcu_timeline",
      name: "Marvel - Complete Release Order"
    }
  ]
};

const builder = new addonBuilder(manifest);

const entries = catalogue.entries
  .map(item => ({
    ...item,
    poster: `https://images.metahub.space/poster/medium/${item.id}/img`,

    // Give each season its own unique catalogue ID.
    catalogueId: item.type === "series" && item.season
      ? `${item.id}:season:${item.season}`
      : item.id
  }))
  .sort((a, b) => a.date.localeCompare(b.date));

// CATALOGUE
builder.defineCatalogHandler(({ type, id, extra }) => {
  if (type !== "other" || id !== "mcu_timeline") {
    return Promise.resolve({ metas: [] });
  }

  let results = entries;

  if (extra?.search) {
    const query = extra.search.toLowerCase();

    results = results.filter(item =>
      item.name.toLowerCase().includes(query)
    );
  }

  const skip = Number(extra?.skip || 0);

  const metas = results.slice(skip, skip + 100).map(item => ({
    id: item.catalogueId,
    type: item.type,
    name: item.name,
    poster: item.poster,
    posterShape: "poster",
    releaseInfo: String(item.date.substring(0, 4)),
    description:
      `${item.continuity} | Released: ${item.date}` +
      (item.season ? ` | Season ${item.season}` : "") +
      (item.phase ? ` | Phase ${item.phase}` : "")
  }));

  return Promise.resolve({ metas });
});

// SEASON-SPECIFIC SERIES DETAILS
builder.defineMetaHandler(async ({ type, id }) => {
  if (type !== "series") {
    return { meta: null };
  }

  const match = id.match(/^(tt\d+):season:(\d+)$/);

  if (!match) {
    return { meta: null };
  }

  const imdbId = match[1];
  const seasonNumber = Number(match[2]);

  try {
    const response = await fetch(
      `https://cinemeta-live.strem.io/meta/series/${imdbId}.json`
    );

    if (!response.ok) {
      throw new Error(`Cinemeta returned ${response.status}`);
    }

    const data = await response.json();
    const originalMeta = data.meta;

    if (!originalMeta) {
      return { meta: null };
    }

    // Keep only episodes belonging to this season.
    const seasonEpisodes = (originalMeta.videos || [])
      .filter(video => Number(video.season) === seasonNumber);

    const catalogueEntry = entries.find(
      item => item.catalogueId === id
    );

    return {
      meta: {
        ...originalMeta,

        // Preserve our unique season ID.
        id,

        // Display the season as its own entry.
        name: catalogueEntry?.name || originalMeta.name,

        // Only show episodes from the selected season.
        videos: seasonEpisodes
      }
    };

  } catch (error) {
    console.error("Season metadata error:", error.message);
    return { meta: null };
  }
});

const PORT = process.env.PORT || 7000;

serveHTTP(builder.getInterface(), { port: PORT });

console.log("================================");
console.log("          MCU TIMELINE");
console.log("================================");
console.log(`Total entries: ${entries.length}`);
console.log("Running at http://localhost:7000");
