// נוצר אוטומטית מ-tools/oba_animations.py. לא לערוך ידנית.
// 9 ההפתעות מקובץ ה-XD, כאנימציות בשלבים.
export const OBA_LIST = [
 {
  "id": "oba1",
  "name": "פעמון בדלת",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "doorbell": "assets/oba/doorbell.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "sound": "doorbell",
     "duration": "sound"
    }
   ]
  }
 },
 {
  "id": "oba2",
  "name": "צליל מסתורי",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "mystery": "assets/oba/mystery.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "sound": "mystery",
     "duration": "sound"
    }
   ]
  }
 },
 {
  "id": "oba3",
  "name": "אזעקה",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "button_red": "assets/oba/button_red.svg",
    "alarm": "assets/oba/alarm.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "sound": "alarm",
     "transition_ms": 2000,
     "duration": 3000,
     "layers": [
      {
       "id": "red",
       "asset": "button_red",
       "enter": "fade",
       "dx": -0.02,
       "dy": -0.003,
       "w": 1.6295999999999997,
       "z": "front"
      }
     ]
    }
   ]
  }
 },
 {
  "id": "oba5",
  "name": "אתה הכי טוב",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "smiley": "assets/oba/smiley.svg",
    "stars": "assets/oba/stars.svg",
    "best": "assets/oba/best.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "sound": "best",
     "transition_ms": 1000,
     "duration": 4000,
     "layers": [
      {
       "id": "face",
       "asset": "smiley",
       "enter": "fade",
       "dx": -0.02,
       "dy": -0.003,
       "w": 1.6295999999999997,
       "z": "front"
      },
      {
       "id": "txt",
       "text": "YOU ARE THE BEST",
       "dy": 0.78,
       "w": 1.6,
       "size": 0.13,
       "color": "#9AA0B4",
       "z": "front"
      }
     ]
    },
    {
     "button": "hide",
     "transition_ms": 300,
     "duration": 1300,
     "layers": [
      {
       "id": "face",
       "asset": "smiley",
       "dx": -0.02,
       "dy": -0.003,
       "w": 1.6295999999999997,
       "z": "front"
      },
      {
       "id": "stars",
       "asset": "stars",
       "dx": -0.003,
       "dy": -0.092,
       "w": 2.689,
       "z": "back",
       "enter": "pop"
      },
      {
       "id": "txt",
       "text": "YOU ARE THE BEST",
       "dy": 1.24,
       "w": 1.6,
       "size": 0.13,
       "color": "#9AA0B4",
       "z": "front"
      }
     ]
    }
   ]
  }
 },
 {
  "id": "oba6",
  "name": "זבוב",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "fly": "assets/oba/fly.gif",
    "buzz": "assets/oba/buzz.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "sound": "buzz",
     "transition_ms": 0,
     "duration": 0,
     "layers": [
      {
       "id": "fly",
       "asset": "fly",
       "dx": 0.099,
       "dy": 0,
       "w": 0.671,
       "rot": 178,
       "z": "back",
       "enter": "none"
      }
     ]
    },
    {
     "transition_ms": 300,
     "duration": 600,
     "layers": [
      {
       "id": "fly",
       "asset": "fly",
       "dx": -0.454,
       "dy": 1.461,
       "w": 0.671,
       "rot": 0,
       "z": "front"
      }
     ]
    },
    {
     "transition_ms": 400,
     "duration": 800,
     "layers": [
      {
       "id": "fly",
       "asset": "fly",
       "dx": 0.947,
       "dy": 0.447,
       "w": 0.671,
       "rot": -169,
       "z": "front"
      }
     ]
    },
    {
     "transition_ms": 200,
     "duration": 200,
     "advance": "tap_object",
     "tap_target": "fly",
     "tap_sound": "buzz",
     "tap_haptic": true,
     "layers": [
      {
       "id": "fly",
       "asset": "fly",
       "dx": -0.868,
       "dy": -2.198,
       "w": 0.671,
       "rot": -41,
       "z": "front"
      }
     ]
    },
    {
     "transition_ms": 700,
     "duration": 700,
     "easing": "ease-in",
     "layers": [
      {
       "id": "fly",
       "asset": "fly",
       "dx": 1.6,
       "dy": 2.9,
       "w": 0.671,
       "rot": 150,
       "z": "front"
      }
     ]
    }
   ],
   "wait_timeout_ms": 20000
  }
 },
 {
  "id": "oba7",
  "name": "ירח וזאב",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "moon": "assets/oba/moon.svg",
    "wolf": "assets/oba/wolf.svg",
    "howl": "assets/oba/howl.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "transition_ms": 400,
     "duration": 400,
     "layers": [
      {
       "id": "moon",
       "asset": "moon",
       "dx": 0.006,
       "dy": 0.009,
       "w": 1.562,
       "z": "front",
       "enter": "fade"
      }
     ]
    },
    {
     "button": "hide",
     "background": "#000000",
     "transition_ms": 800,
     "duration": 800,
     "layers": [
      {
       "id": "moon",
       "asset": "moon",
       "dx": 0,
       "dy": 0,
       "w": 3.262,
       "z": "front"
      }
     ]
    },
    {
     "button": "hide",
     "background": "#000000",
     "sound": "howl",
     "transition_ms": 600,
     "duration": 1000,
     "advance": "tap_object",
     "tap_target": "moon",
     "tap_haptic": true,
     "layers": [
      {
       "id": "moon",
       "asset": "moon",
       "dx": 0,
       "dy": 0,
       "w": 3.262,
       "z": "front"
      },
      {
       "id": "wolf",
       "asset": "wolf",
       "dx": -0.003,
       "dy": 0.614,
       "w": 4.768,
       "z": "front",
       "enter": "fade"
      }
     ]
    },
    {
     "button": "hide",
     "background": "#000000",
     "transition_ms": 300,
     "duration": 300,
     "layers": [
      {
       "id": "moon",
       "asset": "moon",
       "dx": 0,
       "dy": 0,
       "w": 3.262,
       "z": "front"
      }
     ]
    },
    {
     "button": "hide",
     "transition_ms": 600,
     "duration": 600,
     "layers": [
      {
       "id": "moon",
       "asset": "moon",
       "dx": 0.006,
       "dy": 0.009,
       "w": 1.562,
       "z": "front"
      }
     ]
    }
   ],
   "wait_timeout_ms": 20000
  }
 },
 {
  "id": "oba8",
  "name": "פרה",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "cow": "assets/oba/cow.svg",
    "moo": "assets/oba/moo.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "sound": "moo",
     "transition_ms": 600,
     "duration": 3000,
     "layers": [
      {
       "id": "cow",
       "asset": "cow",
       "dx": -0.025,
       "dy": 0.009,
       "w": 2.427,
       "z": "front",
       "enter": "bounce"
      }
     ]
    }
   ]
  }
 },
 {
  "id": "oba9",
  "name": "מים",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "water1": "assets/oba/water1.svg",
    "water2": "assets/oba/water2.svg",
    "water": "assets/oba/water.mp3",
    "drop": "assets/oba/drop.mp3"
   }
  },
  "config": {
   "stages": [
    {
     "button": "show",
     "sound": "water",
     "transition_ms": 2000,
     "duration": 2000,
     "advance": "tap_button",
     "tap_sound": "drop",
     "layers": [
      {
       "id": "water",
       "frames": [
        "water1",
        "water2"
       ],
       "frame_ms": 1000,
       "dx": 0.002,
       "dy": 0.179,
       "w": 3.37,
       "z": "front",
       "clip": "button",
       "enter": "rise"
      }
     ]
    }
   ],
   "wait_timeout_ms": 20000
  }
 },
 {
  "id": "oba10",
  "name": "אזעקה Lottie",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "alarm": "assets/oba/alarm.mp3",
    "alarm_lottie": "assets/lottie/alarm.json"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "sound": "alarm",
     "transition_ms": 0,
     "duration": "lottie",
     "layers": [
      {
       "id": "alarm",
       "lottie": "alarm_lottie",
       "w": 3,
       "z": "front",
       "enter": "none"
      }
     ]
    }
   ],
   "seamless": true
  }
 },
 {
  "id": "oba11",
  "name": "מים Lottie",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "water": "assets/oba/water.mp3",
    "drop": "assets/oba/drop.mp3",
    "water_lottie": "assets/lottie/water.json"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "sound": "water",
     "transition_ms": 0,
     "duration": "lottie",
     "advance": "tap_button",
     "tap_sound": "drop",
     "tap_haptic": true,
     "layers": [
      {
       "id": "water",
       "lottie": "water_lottie",
       "w": 3,
       "z": "front",
       "enter": "none",
       "lottie_segment": [
        0,
        60
       ],
       "lottie_loop_segment": [
        60,
        120
       ]
      }
     ]
    },
    {
     "button": "hide",
     "transition_ms": 0,
     "duration": "lottie",
     "layers": [
      {
       "id": "water",
       "lottie": "water_lottie",
       "w": 3,
       "z": "front",
       "enter": "none",
       "lottie_outro": {
        "loop": [
         60,
         120
        ],
        "every": 10,
        "first": 120,
        "stride": 16,
        "len": 15
       }
      }
     ]
    }
   ],
   "wait_timeout_ms": 20000,
   "seamless": true
  }
 },
 {
  "id": "oba12",
  "name": "התזת סליים",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "splat": "assets/oba/splat.mp3",
    "slime_lottie": "assets/lottie/slime.json"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "sound": "splat",
     "transition_ms": 0,
     "duration": "lottie",
     "layers": [
      {
       "id": "slime",
       "lottie": "slime_lottie",
       "w": 4.5,
       "z": "front",
       "enter": "none"
      }
     ]
    }
   ],
   "seamless": true
  }
 },
 {
  "id": "oba13",
  "name": "בועת מסטיק",
  "rarity_tier": "common",
  "weight": 50,
  "engine_type": "stages",
  "tags": [
   "OBA"
  ],
  "has_sound": true,
  "assets": {
   "files": {
    "gum_blow": "assets/oba/gum_blow.mp3",
    "gum_pop": "assets/oba/gum_pop.mp3",
    "gum_lottie": "assets/lottie/gum.json"
   }
  },
  "config": {
   "stages": [
    {
     "button": "hide",
     "sound": "gum_blow",
     "transition_ms": 0,
     "duration": "lottie",
     "advance": "tap_object",
     "tap_target": "gum",
     "tap_sound": "gum_pop",
     "tap_haptic": true,
     "layers": [
      {
       "id": "gum",
       "lottie": "gum_lottie",
       "w": 4.5,
       "z": "front",
       "enter": "none",
       "lottie_segment": [
        0,
        36
       ],
       "lottie_loop_segment": [
        36,
        96
       ],
       "hit": {
        "dx": 0.03,
        "dy": -0.17,
        "r": 1.16
       }
      }
     ]
    },
    {
     "button": "hide",
     "transition_ms": 0,
     "duration": "lottie",
     "layers": [
      {
       "id": "gum",
       "lottie": "gum_lottie",
       "w": 4.5,
       "z": "front",
       "enter": "none",
       "lottie_segment": [
        100,
        161
       ]
      }
     ]
    }
   ],
   "wait_timeout_ms": 20000,
   "seamless": true
  }
 }
];
