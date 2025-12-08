module.exports = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),

  now: () => {
    return new Date().toISOString().slice(0, 19).replace("T", " ");
  }
};
