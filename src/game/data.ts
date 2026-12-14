import type { ContradictionRule, EvidenceItem, GameSettings, WitnessId, WitnessMemoryModel } from './types.ts';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  musicVolume: 0.45,
  sfxVolume: 0.75,
  voiceVolume: 0.95,
  narrationVolume: 1.0,
  muted: false,
  ambientEnabled: true,
  sfxEnabled: true,
  showPerfPanel: false,
  highQuality: true,
  graphicsPreset: 'medium',
  controlMode: 'auto',
  useOllamaDev: false,
  ollamaModel: 'llama3.2'
};

export function createInitialEvidence(): Record<string, EvidenceItem> {
  return {
    ev_sim_card: {
      id: 'ev_sim_card',
      title: "Aanya's Backup SIM Card",
      zone: 'Indiranagar Metro Exit',
      shortDesc: 'Recovered near the metro stairs; last network ping at 23:28 PM.',
      detail:
        'Physical micro-SIM dropped near Indiranagar Metro Gate B. Carrier log shows Aanya Rao swapped her phone out at 23:28 PM—three minutes after Aria claimed they parted.',
      forensicTag: 'METRO_TELEMETRY',
      x: 980,
      y: 250,
      collected: false
    },
    ev_cctv_log: {
      id: 'ev_cctv_log',
      title: 'Corrupted DVR Power Log',
      zone: 'Apartment Security Gatehouse',
      shortDesc: "Vikram's keycard authorized a manual 11-minute DVR wipe at 23:31 PM.",
      detail:
        'Local gatehouse DVR audit: No power outage occurred. Security Badge VK-04 initiated a manual 11-minute recording suspension from 23:31 to 23:42 PM.',
      forensicTag: 'CCTV_AUDIT',
      x: 270,
      y: 780,
      collected: false
    },
    ev_triage_band: {
      id: 'ev_triage_band',
      title: 'Torn Hospital Triage Wristband',
      zone: "St. Martha's Trauma Wing",
      shortDesc: 'Unregistered 23:38 PM admission matching Aanya Rao blood type.',
      detail:
        'Discarded trauma wristband found outside Observation Room 2: Timestamp 23:38 PM, O-negative blood match, concussion protocol—never entered into the central hospital registry.',
      forensicTag: 'MEDICAL_RECORD',
      x: 1470,
      y: 370,
      collected: false
    },
    ev_delivery_receipt: {
      id: 'ev_delivery_receipt',
      title: 'Encrypted Parcel Receipt #409',
      zone: '12th Main Delivery Alley',
      shortDesc: "Signed by Aanya Rao at 23:33 PM for Kabir's courier bag.",
      detail:
        'Courier dispatch slip #409: Rider Kabir accepted an urgent priority parcel from Aanya Rao outside her apartment gate at 23:33 PM, addressed to the Press Guild.',
      forensicTag: 'COURIER_PING',
      x: 420,
      y: 350,
      collected: false
    },
    ev_toll_tag: {
      id: 'ev_toll_tag',
      title: 'FASTag & Dashcam Ping',
      zone: 'Veridian Corporate Office',
      shortDesc: "Julian's black sedan crossed 12th Main at 23:34 PM.",
      detail:
        'Municipal traffic camera & FASTag toll log: Vehicle KA-03-VX-2042 (registered to Julian Mercer) entered Indiranagar 12th Main at 23:34 PM, contradicting his Whitefield alibi.',
      forensicTag: 'TRAFFIC_CAM',
      x: 1500,
      y: 830,
      collected: false
    },
    ev_press_drive: {
      id: 'ev_press_drive',
      title: "Aanya's Encrypted Press Drive",
      zone: 'Central Case Table / Rooftop Drop',
      shortDesc: 'Contains the Veridian data-leak exposé and Aanya’s final voice memo.',
      detail:
        'Waterproof press drive recovered from the rooftop dropbox: Documents Veridian Systems’ illegal citizen tracking and confirms Aanya is alive in hiding until the truth is published.',
      forensicTag: 'PRESS_ARCHIVE',
      x: 960,
      y: 770,
      collected: false
    }
  };
}

export function createInitialWitnesses(): Record<WitnessId, WitnessMemoryModel> {
  return {
    aria: {
      id: 'aria',
      name: 'Aria',
      role: "Aanya's Close Friend",
      locationLabel: 'Indiranagar Metro',
      colorHex: '#a78bfa',
      x: 960,
      y: 310,
      identity: 'Independent podcast producer and Aanya Rao’s closest confidante.',
      personality: 'Warm, anxious, fiercely protective of Aanya.',
      knownFacts: [
        'Met Aanya near Indiranagar Metro in the rain.',
        'Knew Aanya was preparing an explosive story on Veridian Systems.'
      ],
      unknownFacts: ['That Aanya made it to St. Martha’s Hospital safely.'],
      memories: {
        claimId: 'claim_aria',
        summary: 'Claims she parted ways with Aanya at 11:25 PM and never saw her after.',
        timestampClaim: '23:25 PM',
        statement: 'Around 11:25 PM, we had coffee near the metro, she said she was going straight home, and that was it.'
      },
      secrets: {
        text: 'We argued at 11:28 PM. She slipped me her backup SIM card so nobody could track her, then ran toward the hospital.',
        revealed: false
      },
      knowledgeBoundaries: ['Does not know what happened inside the apartment gatehouse at 11:31 PM.'],
      trust: 60,
      interviewed: false,
      contradictionResolved: false,
      conversationHistory: [],
      reactionToEvidence: {
        ev_sim_card: 'Okay, yes! She gave me that SIM at 11:28 so Julian’s people couldn’t trace her phone.'
      },
      cinematicScript: [
        {
          voiceId: 'aria_01',
          speaker: 'Aria',
          speakerKind: 'witness',
          text: "Aanya wouldn't just vanish. She promised she'd call me the second she reached her apartment.",
          cameraShot: 'ots_witness'
        },
        {
          voiceId: 'aria_02',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: 'What time did you last see her near the Indiranagar Metro?',
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'aria_03',
          speaker: 'Aria',
          speakerKind: 'witness',
          text: 'Around 11:25 PM. We had coffee, she said she was going straight home, and that was it.',
          cameraShot: 'closeup_witness'
        },
        {
          voiceId: 'aria_04',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "Eleven minutes of her building's CCTV are missing right after that. Think carefully, Aria.",
          cameraShot: 'ots_investigator'
        }
      ],
      confrontationScript: [
        {
          voiceId: 'aria_c1',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "We recovered Aanya's backup SIM card from the metro exit. You met her at 11:28, not 11:25.",
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'aria_c2',
          speaker: 'Aria',
          speakerKind: 'witness',
          text: 'Okay, yes! We argued because she was about to publish the Veridian data leak tonight. She slipped me her SIM so nobody could trace her, and ran toward the hospital.',
          cameraShot: 'closeup_witness'
        }
      ]
    },
    vikram: {
      id: 'vikram',
      name: 'Vikram',
      role: 'Apartment Security Guard',
      locationLabel: 'Security Gatehouse',
      colorHex: '#10b981',
      x: 360,
      y: 860,
      identity: 'Night-shift security guard at Aanya’s Indiranagar apartment complex.',
      personality: 'Gruff, weary, defensive under pressure.',
      knownFacts: ['Was assigned to the main gatehouse from 22:00 to 06:00.'],
      unknownFacts: ['That the DVR keeps an immutable local keycard audit log.'],
      memories: {
        claimId: 'claim_vikram',
        summary: 'Claims he never left the gate and never touched the CCTV DVR.',
        timestampClaim: '23:31–23:42 PM',
        statement: 'I was at the gate all night. Nobody came in, and I never touched that DVR.'
      },
      secrets: {
        text: 'A man in a black sedan paid me fifty thousand rupees to step away for 11 minutes and swipe my badge on the DVR.',
        revealed: false
      },
      knowledgeBoundaries: ['Did not know the driver was Julian Mercer from Veridian Systems.'],
      trust: 45,
      interviewed: false,
      contradictionResolved: false,
      conversationHistory: [],
      reactionToEvidence: {
        ev_cctv_log: 'The DVR log has my badge number? Alright... someone in a black sedan paid me to step away for eleven minutes.'
      },
      cinematicScript: [
        {
          voiceId: 'vikram_01',
          speaker: 'Vikram',
          speakerKind: 'witness',
          text: "I already told the police everything. I don't know why you're asking me again.",
          cameraShot: 'ots_witness'
        },
        {
          voiceId: 'vikram_02',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "Because your statement doesn't match the building's power log.",
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'vikram_03',
          speaker: 'Vikram',
          speakerKind: 'witness',
          text: 'I was at the gate all night. Nobody came in, and I never touched that DVR.',
          cameraShot: 'closeup_witness'
        },
        {
          voiceId: 'vikram_04',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "Someone wiped eleven minutes between 11:31 and 11:42. We'll find out who.",
          cameraShot: 'ots_investigator'
        }
      ],
      confrontationScript: [
        {
          voiceId: 'vikram_c1',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: 'The DVR log shows your own security keycard authorized a manual wipe at 11:31 PM.',
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'vikram_c2',
          speaker: 'Vikram',
          speakerKind: 'witness',
          text: "Look, a guy in a black sedan handed me fifty thousand rupees just to step away for eleven minutes! I didn't know they were hunting a journalist.",
          cameraShot: 'closeup_witness'
        }
      ]
    },
    meera: {
      id: 'meera',
      name: 'Dr. Meera',
      role: 'Hospital Doctor',
      locationLabel: "St. Martha's Hospital",
      colorHex: '#38bdf8',
      x: 1410,
      y: 440,
      identity: 'Senior attending physician at St. Martha’s Trauma Wing.',
      personality: 'Composed, ethical, fiercely protective of vulnerable patients.',
      knownFacts: ['Handled trauma admissions during the 23:30–00:30 rainstorm.'],
      unknownFacts: ['That Kabir successfully delivered Aanya’s encrypted drive to the Press Guild rooftop.'],
      memories: {
        claimId: 'claim_meera',
        summary: 'Claims no patient matching Aanya Rao was treated at St. Martha’s.',
        timestampClaim: '23:38 PM',
        statement: 'We log every patient into the central registry. If she isn’t on the chart, she wasn’t here.'
      },
      secrets: {
        text: 'Aanya stumbled in bleeding at 23:38 after escaping a black sedan. I hid her in Observation Room 2 off the books to protect her.',
        revealed: false
      },
      knowledgeBoundaries: ['Refuses to reveal Observation Room 2 until she knows the investigator can be trusted.'],
      trust: 55,
      interviewed: false,
      contradictionResolved: false,
      conversationHistory: [],
      reactionToEvidence: {
        ev_triage_band: 'Keep your voice down. She is in Observation Room 2—I kept her off the registry so Julian’s fixers couldn’t trace her.'
      },
      cinematicScript: [
        {
          voiceId: 'meera_01',
          speaker: 'Dr. Meera',
          speakerKind: 'witness',
          text: "It's been a chaotic rainy night in trauma. I don't recall anyone matching Aanya Rao.",
          cameraShot: 'ots_witness'
        },
        {
          voiceId: 'meera_02',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: 'Even an unscheduled walk-in with a head injury around 11:38?',
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'meera_03',
          speaker: 'Dr. Meera',
          speakerKind: 'witness',
          text: "We log every patient into the central registry. If she isn't on the chart, she wasn't here.",
          cameraShot: 'closeup_witness'
        },
        {
          voiceId: 'meera_04',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: 'Sometimes off-record care is the only way to keep someone alive, Doctor.',
          cameraShot: 'ots_investigator'
        }
      ],
      confrontationScript: [
        {
          voiceId: 'meera_c1',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "We found a torn triage wristband in the hallway—11:38 PM, matching Aanya's blood type.",
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'meera_c2',
          speaker: 'Dr. Meera',
          speakerKind: 'witness',
          text: "Keep your voice down. She stumbled in bleeding after escaping a black sedan. I hid her in Observation Room 2 off the books so Julian's fixers couldn't find her.",
          cameraShot: 'closeup_witness'
        }
      ]
    },
    kabir: {
      id: 'kabir',
      name: 'Kabir',
      role: 'Delivery Rider',
      locationLabel: '12th Main Alley',
      colorHex: '#00f5d4',
      x: 340,
      y: 440,
      identity: 'Late-night quick-commerce delivery rider working Indiranagar 12th Main.',
      personality: 'Fast-talking, observant, nervous about getting tangled with corporate fixers.',
      knownFacts: ['Was parked near the tea stall on 12th Main at 23:33 PM.'],
      unknownFacts: ['Whether Aanya survived the chase after he sped away.'],
      memories: {
        claimId: 'claim_kabir',
        summary: 'Claims he only watched a black sedan speed away and spoke to no one.',
        timestampClaim: '23:33–23:35 PM',
        statement: 'Only a black sedan speeding off at 11:35. I didn’t talk to anyone, I swear.'
      },
      secrets: {
        text: 'Aanya handed me her encrypted press drive at 23:33 PM and begged me to leave it at the Press Guild rooftop dropbox.',
        revealed: false
      },
      knowledgeBoundaries: ['Does not know what is stored on the encrypted press drive.'],
      trust: 50,
      interviewed: false,
      contradictionResolved: false,
      conversationHistory: [],
      reactionToEvidence: {
        ev_delivery_receipt: 'She shoved that encrypted drive into my bag at 11:33 and told me to drop it at the Press Guild rooftop!'
      },
      cinematicScript: [
        {
          voiceId: 'kabir_01',
          speaker: 'Kabir',
          speakerKind: 'witness',
          text: 'Man, I was just waiting out the rain near the tea stall on 12th Main.',
          cameraShot: 'ots_witness'
        },
        {
          voiceId: 'kabir_02',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "Did you see anyone near Aanya's gate around 11:33?",
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'kabir_03',
          speaker: 'Kabir',
          speakerKind: 'witness',
          text: "Only a black sedan speeding off at 11:35. I didn't talk to anyone, I swear.",
          cameraShot: 'closeup_witness'
        },
        {
          voiceId: 'kabir_04',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: 'Your delivery app pinged right outside her building at 11:33, Kabir.',
          cameraShot: 'ots_investigator'
        }
      ],
      confrontationScript: [
        {
          voiceId: 'kabir_c1',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "Parcel receipt 409—signed by Aanya Rao at 11:33 PM. You didn't just watch from the tea stall.",
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'kabir_c2',
          speaker: 'Kabir',
          speakerKind: 'witness',
          text: "She shoved an encrypted drive in my bag and begged me to drop it at the Press Guild rooftop if she didn't make it! That black sedan nearly ran me off the road.",
          cameraShot: 'closeup_witness'
        }
      ]
    },
    julian: {
      id: 'julian',
      name: 'Julian',
      role: 'Veridian Tech Executive',
      locationLabel: 'Corporate Office',
      colorHex: '#f43f5e',
      x: 1420,
      y: 880,
      identity: 'VP of Infrastructure at Veridian Systems, Whitefield.',
      personality: 'Smooth, arrogant, ruthlessly pragmatic.',
      knownFacts: ['Aanya Rao’s report would expose Veridian’s illegal citizen surveillance.'],
      unknownFacts: ['That Aanya survived and reached St. Martha’s Hospital.'],
      memories: {
        claimId: 'claim_julian',
        summary: 'Claims he was in Whitefield all night and never drove to Indiranagar.',
        timestampClaim: '23:34 PM',
        statement: 'I was in Whitefield on a board call all night. I don’t drive out in this rain.'
      },
      secrets: {
        text: 'I drove to Indiranagar at 23:34, paid off the guard to wipe the CCTV, and tried to intercept Aanya’s drive.',
        revealed: false
      },
      knowledgeBoundaries: ['Believes the 11-minute wipe erased all proof of his presence.'],
      trust: 35,
      interviewed: false,
      contradictionResolved: false,
      conversationHistory: [],
      reactionToEvidence: {
        ev_toll_tag: 'A FASTag ping proves nothing—someone could have borrowed my car!'
      },
      cinematicScript: [
        {
          voiceId: 'julian_01',
          speaker: 'Julian',
          speakerKind: 'witness',
          text: "You're wasting your time in Indiranagar, Investigator. I was in Whitefield on a board call all night.",
          cameraShot: 'ots_witness'
        },
        {
          voiceId: 'julian_02',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: "Aanya Rao was hours away from publishing a report on Veridian's citizen data leak.",
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'julian_03',
          speaker: 'Julian',
          speakerKind: 'witness',
          text: "Journalists chase ghosts every week. I've never met Aanya Rao, and I don't drive out in this rain.",
          cameraShot: 'closeup_witness'
        },
        {
          voiceId: 'julian_04',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: 'In Bengaluru, every toll gate and dashcam remembers what you try to forget.',
          cameraShot: 'ots_investigator'
        }
      ],
      confrontationScript: [
        {
          voiceId: 'julian_c1',
          speaker: 'Investigator',
          speakerKind: 'investigator',
          text: 'Your FASTag and dashcam pinged Indiranagar 12th Main at 23:34 PM—right in the middle of the missing eleven minutes.',
          cameraShot: 'ots_investigator'
        },
        {
          voiceId: 'julian_c2',
          speaker: 'Julian',
          speakerKind: 'witness',
          text: "Fine! I sent my team to recover stolen corporate data before she ruined Veridian. If you publish that drive, you'll destroy thousands of jobs!",
          cameraShot: 'closeup_witness'
        }
      ]
    }
  };
}

export function createInitialContradictions(): Record<string, ContradictionRule> {
  return {
    con_aria: {
      id: 'con_aria',
      witnessId: 'aria',
      title: '11:25 PM Alibi vs. 11:28 PM Metro SIM Ping',
      claimSummary: 'Aria claims she parted ways with Aanya at 23:25 PM.',
      requiredEvidenceId: 'ev_sim_card',
      explanation:
        "Aanya's backup SIM card pinged at Indiranagar Metro Gate B at 23:28 PM—confirming Aria met her later and took her SIM to shield her.",
      trustDeltaOnConfront: 15,
      discovered: false
    },
    con_vikram: {
      id: 'con_vikram',
      witnessId: 'vikram',
      title: 'Gatehouse Alibi vs. DVR Keycard Wipe',
      claimSummary: 'Vikram claims he never left the gate and never touched the DVR.',
      requiredEvidenceId: 'ev_cctv_log',
      explanation:
        "The Corrupted DVR Power Log proves Vikram's security badge VK-04 manually suspended CCTV recording from 23:31 to 23:42 PM.",
      trustDeltaOnConfront: 12,
      discovered: false
    },
    con_meera: {
      id: 'con_meera',
      witnessId: 'meera',
      title: 'Empty Registry vs. 11:38 PM Triage Wristband',
      claimSummary: 'Dr. Meera claims no patient matching Aanya Rao entered Trauma.',
      requiredEvidenceId: 'ev_triage_band',
      explanation:
        "The Torn Triage Wristband (23:38 PM, O-negative) proves Dr. Meera treated Aanya off-record and hid her in Observation Room 2.",
      trustDeltaOnConfront: 20,
      discovered: false
    },
    con_kabir: {
      id: 'con_kabir',
      witnessId: 'kabir',
      title: 'Tea Stall Story vs. Parcel Receipt #409',
      claimSummary: 'Kabir claims he only watched from the tea stall and spoke to no one.',
      requiredEvidenceId: 'ev_delivery_receipt',
      explanation:
        'Encrypted Parcel Receipt #409 proves Aanya handed Kabir her press drive at 23:33 PM right outside her gate.',
      trustDeltaOnConfront: 15,
      discovered: false
    },
    con_julian: {
      id: 'con_julian',
      witnessId: 'julian',
      title: 'Whitefield Board Call vs. 12th Main FASTag Ping',
      claimSummary: 'Julian claims he stayed in Whitefield all night and never drove out.',
      requiredEvidenceId: 'ev_toll_tag',
      explanation:
        "Municipal FASTag & dashcam records place Julian's black sedan on Indiranagar 12th Main at 23:34 PM during the 11-minute blackout.",
      trustDeltaOnConfront: -15,
      discovered: false
    }
  };
}
