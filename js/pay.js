// Coin packs for real money. This file only holds the offer.
// Selling needs a merchant account and a server that confirms each payment and stores the coins per player:
// coins in this browser's storage prove nothing. Until that exists READY stays false and nothing can be bought.
export const READY = false;
export const PACKS = [
  { coins: 1000, chf: '2.00', name: 'Handvoll' },
  { coins: 3000, chf: '5.00', name: 'Beutel' },
  { coins: 7000, chf: '10.00', name: 'Kiste' },
  { coins: 16000, chf: '20.00', name: 'Tresor' },
];
