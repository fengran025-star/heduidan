// Captured from the official model for the exact fictional messages below.
export const batchRecord = {
  "capturedAt": "2026-11-26T13:06:11.388Z",
  "model": "deepseek-flash",
  "mails": [
    "From: Nia Clarke, Haven Optics\nSubject: Retail packs for our winter counter\n\nFor the display stand, use Counter_12.pdf for DS-8X and start making the 900 cartons on our order.\nThe pocket loupe (LW-4X) goes to another packing house. PocketSleeve_v6.pdf is the artwork for LW-4X.\nThe retail box measures 89 x 51 x 43 mm. Each loupe comes with a bag and an insert.",
    "From: Ellis, print shop\nSubject: Collection space\n\nOne pallet will take 600 flat boxes. Would you like us to make the balance now, or will it follow later?",
    "From: Nia Clarke, Haven Optics\nSubject: Release for the first collection\n\nOne pallet for the winter launch, please. This releases 600 of the 1,200 LW-4X retail boxes for printing. Reserve board for the balance of 600 until I issue a second release."
  ],
  "lines": [
    {
      "sku": "DS-8X",
      "active": "Counter_12.pdf",
      "scope": "bulk",
      "currentEvidence": {
        "mail": 1,
        "quote": "For the display stand, use Counter_12.pdf for DS-8X and start making the 900 cartons on our order."
      },
      "decisionEvidence": {
        "mail": 1,
        "quote": "For the display stand, use Counter_12.pdf for DS-8X and start making the 900 cartons on our order."
      }
    },
    {
      "sku": "LW-4X",
      "active": "PocketSleeve_v6.pdf",
      "scope": "bulk",
      "currentEvidence": {
        "mail": 1,
        "quote": "PocketSleeve_v6.pdf is the artwork for LW-4X."
      },
      "decisionEvidence": {
        "mail": 3,
        "quote": "This releases 600 of the 1,200 LW-4X retail boxes for printing."
      }
    }
  ]
};
