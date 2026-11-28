// Jest stand-in for AsyncStorage (in-memory).
const m = new Map();
module.exports = {
  __esModule: true,
  default: {
    getItem: async k => m.get(k) ?? null,
    setItem: async (k, v) => void m.set(k, v),
    removeItem: async k => void m.delete(k),
    setMany: async o => Object.entries(o).forEach(([k, v]) => m.set(k, v)),
    removeMany: async ks => ks.forEach(k => m.delete(k)),
  },
};
