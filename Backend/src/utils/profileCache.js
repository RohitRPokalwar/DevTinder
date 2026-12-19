// One shared cache of PUBLIC profiles (max 100 people, the least recently used is dropped).
// Two places need it: the profile routes (read and fill it) and the payment webhook
// (delete a person's entry after they buy premium, so others see the new badge at once).
const LRUCache = require("./LRUCache");

module.exports = new LRUCache(100);   // ONE shared instance for the whole server
