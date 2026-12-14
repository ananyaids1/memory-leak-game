import asyncio
import os
import edge_tts

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "voices")

LINES = [
    ("intro_01", "en-IN-NeerjaNeural", "-4%", "-2Hz", "Bengaluru, 2042. Rain falls over Indiranagar. Aanya Rao was walking home with the story of the year."),
    ("intro_02", "en-IN-NeerjaNeural", "-4%", "-2Hz", "At 11:31 PM, her phone rang. Eleven minutes of security footage vanished. By 11:42, she was gone."),

    ("aria_01", "en-IN-NeerjaNeural", "+3%", "+2Hz", "Aanya wouldn't just vanish. She promised she'd call me the second she reached her apartment."),
    ("aria_02", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "What time did you last see her near the Indiranagar Metro?"),
    ("aria_03", "en-IN-NeerjaNeural", "+0%", "+0Hz", "Around 11:25 PM. We had coffee, she said she was going straight home, and that was it."),
    ("aria_04", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Eleven minutes of her building's CCTV are missing right after that. Think carefully, Aria."),
    ("aria_c1", "en-US-AndrewMultilingualNeural", "+0%", "-2Hz", "We recovered Aanya's backup SIM card from the metro exit. You met her at 11:28, not 11:25."),
    ("aria_c2", "en-IN-NeerjaNeural", "+4%", "+2Hz", "Okay, yes! We argued because she was about to publish the Veridian data leak tonight. She slipped me her SIM so nobody could trace her, and ran toward the hospital."),

    ("vikram_01", "en-IN-PrabhatNeural", "-6%", "-6Hz", "I already told the police everything. I don't know why you're asking me again."),
    ("vikram_02", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Because your statement doesn't match the building's power log."),
    ("vikram_03", "en-IN-PrabhatNeural", "-4%", "-6Hz", "I was at the gate all night. Nobody came in, and I never touched that DVR."),
    ("vikram_04", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Someone wiped eleven minutes between 11:31 and 11:42. We'll find out who."),
    ("vikram_c1", "en-US-AndrewMultilingualNeural", "+0%", "-2Hz", "The DVR log shows your own security keycard authorized a manual wipe at 11:31 PM."),
    ("vikram_c2", "en-IN-PrabhatNeural", "-2%", "-4Hz", "Look, a guy in a black sedan handed me fifty thousand rupees just to step away for eleven minutes! I didn't know they were hunting a journalist."),

    ("meera_01", "en-GB-SoniaNeural", "-4%", "-2Hz", "It's been a chaotic rainy night in trauma. I don't recall anyone matching Aanya Rao."),
    ("meera_02", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Even an unscheduled walk-in with a head injury around 11:38?"),
    ("meera_03", "en-GB-SoniaNeural", "-4%", "-2Hz", "We log every patient into the central registry. If she isn't on the chart, she wasn't here."),
    ("meera_04", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Sometimes off-record care is the only way to keep someone alive, Doctor."),
    ("meera_c1", "en-US-AndrewMultilingualNeural", "+0%", "-2Hz", "We found a torn triage wristband in the hallway, 11:38 PM, matching Aanya's blood type."),
    ("meera_c2", "en-GB-SoniaNeural", "-3%", "-2Hz", "Keep your voice down. She stumbled in bleeding after escaping a black sedan. I hid her in Observation Room 2 off the books so Julian's fixers couldn't find her."),

    ("kabir_01", "en-IN-PrabhatNeural", "+8%", "+4Hz", "Man, I was just waiting out the rain near the tea stall on 12th Main."),
    ("kabir_02", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Did you see anyone near Aanya's gate around 11:33?"),
    ("kabir_03", "en-IN-PrabhatNeural", "+8%", "+4Hz", "Only a black sedan speeding off at 11:35. I didn't talk to anyone, I swear."),
    ("kabir_04", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Your delivery app pinged right outside her building at 11:33, Kabir."),
    ("kabir_c1", "en-US-AndrewMultilingualNeural", "+0%", "-2Hz", "Parcel receipt 409, signed by Aanya Rao at 11:33 PM. You didn't just watch from the tea stall."),
    ("kabir_c2", "en-IN-PrabhatNeural", "+9%", "+4Hz", "She shoved an encrypted drive in my bag and begged me to drop it at the Press Guild rooftop if she didn't make it! That black sedan nearly ran me off the road."),

    ("julian_01", "en-GB-RyanNeural", "-4%", "-5Hz", "You're wasting your time in Indiranagar, Investigator. I was in Whitefield on a board call all night."),
    ("julian_02", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "Aanya Rao was hours away from publishing a report on Veridian's citizen data leak."),
    ("julian_03", "en-GB-RyanNeural", "-4%", "-5Hz", "Journalists chase ghosts every week. I've never met Aanya Rao, and I don't drive out in this rain."),
    ("julian_04", "en-US-AndrewMultilingualNeural", "-2%", "-2Hz", "In Bengaluru, every toll gate and dashcam remembers what you try to forget."),
    ("julian_c1", "en-US-AndrewMultilingualNeural", "+0%", "-2Hz", "Your FASTag and dashcam pinged Indiranagar 12th Main at 11:34 PM, right in the middle of the missing eleven minutes."),
    ("julian_c2", "en-GB-RyanNeural", "-2%", "-5Hz", "Fine! I sent my team to recover stolen corporate data before she ruined Veridian. If you publish that drive, you'll destroy thousands of jobs!")
]

async def gen_one(sem, lid, voice, rate, pitch, text):
    async with sem:
        out_path = os.path.join(OUT_DIR, f"{lid}.mp3")
        comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
        await comm.save(out_path)

async def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    # Remove old robotic wavs
    for fn in os.listdir(OUT_DIR):
        if fn.endswith(".wav"):
            os.remove(os.path.join(OUT_DIR, fn))
    sem = asyncio.Semaphore(6)
    await asyncio.gather(*(gen_one(sem, *line) for line in LINES))
    print(f"Generated {len(LINES)} realistic neural MP3 voices in {OUT_DIR}")

if __name__ == "__main__":
    asyncio.run(main())
