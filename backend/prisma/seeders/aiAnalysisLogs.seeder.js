// No static AI logs are seeded — all AI analysis logs are generated live by Gemini.
async function seedAiAnalysisLogs() {
  return { createdCount: 0 };
}

module.exports = { seedAiAnalysisLogs };
