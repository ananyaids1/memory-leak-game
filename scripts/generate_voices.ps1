Add-Type -AssemblyName System.Speech
$outDir = Join-Path (Get-Location) "public\voices"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$lines = @(
  @{ id = "intro_01"; voice = "Microsoft Zira Desktop"; rate = -1; text = "Bengaluru, 2042. Rain falls over Indiranagar. Aanya Rao was walking home with the story of the year." },
  @{ id = "intro_02"; voice = "Microsoft Zira Desktop"; rate = 0;  text = "At 11:31 PM, her phone rang. Eleven minutes of security footage vanished. By 11:42, she was gone." },

  @{ id = "aria_01"; voice = "Microsoft Zira Desktop"; rate = 1; text = "Aanya wouldn't just vanish. She promised she'd call me the second she reached her apartment." },
  @{ id = "aria_02"; voice = "Microsoft David Desktop"; rate = 0; text = "What time did you last see her near the Indiranagar Metro?" },
  @{ id = "aria_03"; voice = "Microsoft Zira Desktop"; rate = 1; text = "Around 11:25 PM. We had coffee, she said she was going straight home, and that was it." },
  @{ id = "aria_04"; voice = "Microsoft David Desktop"; rate = 0; text = "Eleven minutes of her building's CCTV are missing right after that. Think carefully, Aria." },
  @{ id = "aria_c1"; voice = "Microsoft David Desktop"; rate = 0; text = "We recovered Aanya's backup SIM card from the metro exit. You met her at 11:28, not 11:25." },
  @{ id = "aria_c2"; voice = "Microsoft Zira Desktop"; rate = 1; text = "Okay, yes! We argued because she was about to publish the Veridian data leak tonight. She slipped me her SIM so nobody could trace her, and ran toward the hospital." },

  @{ id = "vikram_01"; voice = "Microsoft David Desktop"; rate = -1; text = "I already told the police everything. I don't know why you're asking me again." },
  @{ id = "vikram_02"; voice = "Microsoft David Desktop"; rate = 0;  text = "Because your statement doesn't match the building's power log." },
  @{ id = "vikram_03"; voice = "Microsoft David Desktop"; rate = -1; text = "I was at the gate all night. Nobody came in, and I never touched that DVR." },
  @{ id = "vikram_04"; voice = "Microsoft David Desktop"; rate = 0;  text = "Someone wiped eleven minutes between 11:31 and 11:42. We'll find out who." },
  @{ id = "vikram_c1"; voice = "Microsoft David Desktop"; rate = 0;  text = "The DVR log shows your own security keycard authorized a manual wipe at 11:31 PM." },
  @{ id = "vikram_c2"; voice = "Microsoft David Desktop"; rate = -1; text = "Look, a guy in a black sedan handed me fifty thousand rupees just to step away for eleven minutes! I didn't know they were hunting a journalist." },

  @{ id = "meera_01"; voice = "Microsoft Zira Desktop"; rate = 0; text = "It's been a chaotic rainy night in trauma. I don't recall anyone matching Aanya Rao." },
  @{ id = "meera_02"; voice = "Microsoft David Desktop"; rate = 0; text = "Even an unscheduled walk-in with a head injury around 11:38?" },
  @{ id = "meera_03"; voice = "Microsoft Zira Desktop"; rate = 0; text = "We log every patient into the central registry. If she isn't on the chart, she wasn't here." },
  @{ id = "meera_04"; voice = "Microsoft David Desktop"; rate = 0; text = "Sometimes off-record care is the only way to keep someone alive, Doctor." },
  @{ id = "meera_c1"; voice = "Microsoft David Desktop"; rate = 0; text = "We found a torn triage wristband in the hallway, 11:38 PM, matching Aanya's blood type." },
  @{ id = "meera_c2"; voice = "Microsoft Zira Desktop"; rate = 0; text = "Keep your voice down. She stumbled in bleeding after escaping a black sedan. I hid her in Observation Room 2 off the books so Julian's fixers couldn't find her." },

  @{ id = "kabir_01"; voice = "Microsoft David Desktop"; rate = 2; text = "Man, I was just waiting out the rain near the tea stall on 12th Main." },
  @{ id = "kabir_02"; voice = "Microsoft David Desktop"; rate = 0; text = "Did you see anyone near Aanya's gate around 11:33?" },
  @{ id = "kabir_03"; voice = "Microsoft David Desktop"; rate = 2; text = "Only a black sedan speeding off at 11:35. I didn't talk to anyone, I swear." },
  @{ id = "kabir_04"; voice = "Microsoft David Desktop"; rate = 0; text = "Your delivery app pinged right outside her building at 11:33, Kabir." },
  @{ id = "kabir_c1"; voice = "Microsoft David Desktop"; rate = 0; text = "Parcel receipt 409, signed by Aanya Rao at 11:33 PM. You didn't just watch from the tea stall." },
  @{ id = "kabir_c2"; voice = "Microsoft David Desktop"; rate = 2; text = "She shoved an encrypted drive in my bag and begged me to drop it at the Press Guild rooftop if she didn't make it! That black sedan nearly ran me off the road." },

  @{ id = "julian_01"; voice = "Microsoft David Desktop"; rate = -2; text = "You're wasting your time in Indiranagar, Investigator. I was in Whitefield on a board call all night." },
  @{ id = "julian_02"; voice = "Microsoft David Desktop"; rate = 0;  text = "Aanya Rao was hours away from publishing a report on Veridian's citizen data leak." },
  @{ id = "julian_03"; voice = "Microsoft David Desktop"; rate = -2; text = "Journalists chase ghosts every week. I've never met Aanya Rao, and I don't drive out in this rain." },
  @{ id = "julian_04"; voice = "Microsoft David Desktop"; rate = 0;  text = "In Bengaluru, every toll gate and dashcam remembers what you try to forget." },
  @{ id = "julian_c1"; voice = "Microsoft David Desktop"; rate = 0;  text = "Your FASTag and dashcam pinged Indiranagar 12th Main at 11:34 PM, right in the middle of the missing eleven minutes." },
  @{ id = "julian_c2"; voice = "Microsoft David Desktop"; rate = -2; text = "Fine! I sent my team to recover stolen corporate data before she ruined Veridian. If you publish that drive, you'll destroy thousands of jobs!" }
)

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
foreach ($item in $lines) {
  $path = Join-Path $outDir ($item.id + ".wav")
  $synth.SelectVoice($item.voice)
  $synth.Rate = $item.rate
  $synth.SetOutputToWaveFile($path)
  $synth.Speak($item.text)
}
$synth.SetOutputToNull()
$synth.Dispose()
Write-Host ("Generated " + $lines.Count + " voice files in " + $outDir)
