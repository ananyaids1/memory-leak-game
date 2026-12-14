import asyncio
import os
import edge_tts

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "voices")

# ONE canonical deep, intimidating male narrator voice for the entire game
CANONICAL_VOICE = "en-GB-RyanNeural"
CANONICAL_RATE = "-18%"
CANONICAL_PITCH = "-14Hz"

LINES = [
    ("intro_dark_1", "Every city hides a secret."),
    ("intro_dark_2", "Every memory hides a lie."),
    ("intro_dark_3", "Eleven minutes... Eleven minutes were erased."),
    ("intro_dark_4", "But someone remembers."),
    ("intro_dark_5", "Are you ready to discover what really happened?"),
    ("intro_00", "Eleven minutes disappeared. But someone remembers what happened."),
    ("intro_01", "Bengaluru, 2042. Rain falls over Indiranagar. Aanya Rao was walking home with the story of the year."),
    ("intro_02", "At 11:31 PM, her phone rang. Eleven minutes of security footage vanished. By 11:42, she was gone."),

    ("aria_01", "Aanya wouldn't just vanish. She promised she'd call me the second she reached her apartment."),
    ("aria_02", "What time did you last see her near the Indiranagar Metro?"),
    ("aria_03", "Around 11:25 PM. We had coffee, she said she was going straight home, and that was it."),
    ("aria_04", "Eleven minutes of her building's CCTV are missing right after that. Think carefully, Aria."),
    ("aria_c1", "We recovered Aanya's backup SIM card from the metro exit. You met her at 11:28, not 11:25."),
    ("aria_c2", "Okay, yes! We argued because she was about to publish the Veridian data leak tonight. She slipped me her SIM so nobody could trace her, and ran toward the hospital."),

    ("vikram_01", "I already told the police everything. I don't know why you're asking me again."),
    ("vikram_02", "Because your statement doesn't match the building's power log."),
    ("vikram_03", "I was at the gate all night. Nobody came in, and I never touched that DVR."),
    ("vikram_04", "Someone wiped eleven minutes between 11:31 and 11:42. We'll find out who."),
    ("vikram_c1", "The DVR log shows your own security keycard authorized a manual wipe at 11:31 PM."),
    ("vikram_c2", "Look, a guy in a black sedan handed me fifty thousand rupees just to step away for eleven minutes! I didn't know they were hunting a journalist."),

    ("meera_01", "It's been a chaotic rainy night in trauma. I don't recall anyone matching Aanya Rao."),
    ("meera_02", "Even an unscheduled walk-in with a head injury around 11:38?"),
    ("meera_03", "We log every patient into the central registry. If she isn't on the chart, she wasn't here."),
    ("meera_04", "Sometimes off-record care is the only way to keep someone alive, Doctor."),
    ("meera_c1", "We found a torn triage wristband in the hallway, 11:38 PM, matching Aanya's blood type."),
    ("meera_c2", "Keep your voice down. She stumbled in bleeding after escaping a black sedan. I hid her in Observation Room 2 off the books so Julian's fixers couldn't find her."),

    ("kabir_01", "Man, I was just waiting out the rain near the tea stall on 12th Main."),
    ("kabir_02", "Did you see anyone near Aanya's gate around 11:33?"),
    ("kabir_03", "Only a black sedan speeding off at 11:35. I didn't talk to anyone, I swear."),
    ("kabir_04", "Your delivery app pinged right outside her building at 11:33, Kabir."),
    ("kabir_c1", "Parcel receipt 409, signed by Aanya Rao at 11:33 PM. You didn't just watch from the tea stall."),
    ("kabir_c2", "She shoved an encrypted drive in my bag and begged me to drop it at the Press Guild rooftop if she didn't make it! That black sedan nearly ran me off the road."),

    ("julian_01", "You're wasting your time in Indiranagar, Investigator. I was in Whitefield on a board call all night."),
    ("julian_02", "Aanya Rao was hours away from publishing a report on Veridian's citizen data leak."),
    ("julian_03", "Journalists chase ghosts every week. I've never met Aanya Rao, and I don't drive out in this rain."),
    ("julian_04", "In Bengaluru, every toll gate and dashcam remembers what you try to forget."),
    ("julian_c1", "Your FASTag and dashcam pinged Indiranagar 12th Main at 11:34 PM, right in the middle of the missing eleven minutes."),
    ("julian_c2", "Fine! I sent my team to recover stolen corporate data before she ruined Veridian. If you publish that drive, you'll destroy thousands of jobs!")
]

async def gen_one(sem, lid, text):
    async with sem:
        out_path = os.path.join(OUT_DIR, f"{lid}.mp3")
        comm = edge_tts.Communicate(text, CANONICAL_VOICE, rate=CANONICAL_RATE, pitch=CANONICAL_PITCH)
        await comm.save(out_path)

async def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    sem = asyncio.Semaphore(6)
    await asyncio.gather(*(gen_one(sem, lid, text) for lid, text in LINES))
    print(f"Generated {len(LINES)} canonical deep male narrator MP3s in {OUT_DIR}")

if __name__ == "__main__":
    asyncio.run(main())
