// No static placeholder exchange accounts — users link real/testnet broker keys live in the app.
async function seedExchangeAccounts() {
  return { createdCount: 0 };
}

module.exports = { seedExchangeAccounts };
