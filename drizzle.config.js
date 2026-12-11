// Used only by `npm run db:generate` to write SQL migrations into ./drizzle after a schema change.
// The app applies those migrations itself on start-up, so end users never run drizzle-kit.
const config = {
  dialect: "postgresql",
  schema: "./src/db/schema.js",
  out: "./drizzle",
};

export default config;
