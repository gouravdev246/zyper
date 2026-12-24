$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$phrases = @(
  "Hey Zypee",
  "Hi Zypee",
  "Hy Zypee",
  "Hyy Zypee",
  "Zypee"
)

try {
  $recognizer = New-Object System.Speech.Recognition.SpeechRecognitionEngine
  $choices = New-Object System.Speech.Recognition.Choices $phrases
  $builder = New-Object System.Speech.Recognition.GrammarBuilder $choices
  $grammar = New-Object System.Speech.Recognition.Grammar $builder
  $recognizer.LoadGrammar($grammar)
  $recognizer.SetInputToDefaultAudioDevice()

  $state = [hashtable]::Synchronized(@{ LastTrigger = [DateTime]::MinValue })

  Register-ObjectEvent -InputObject $recognizer -EventName "SpeechRecognized" -MessageData $state -Action {
    $res = $EventArgs.Result
    if ($null -eq $res) { return }
    if ($res.Confidence -lt 0.60) { return }

    $now = [DateTime]::UtcNow
    if (($now - $Event.MessageData.LastTrigger).TotalMilliseconds -lt 1800) { return }
    $Event.MessageData.LastTrigger = $now

    $ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $payload = @{
      type = "detected"
      keyword = "Hyy Zypee"
      matchedPhrase = $res.Text
      score = [Math]::Round($res.Confidence, 3)
      timestamp = $ts
      source = "windows-sapi"
    } | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($payload)
    [Console]::Out.Flush()
  } | Out-Null

  $recognizer.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
  [Console]::Out.WriteLine((@{ type = "sapi_ready" } | ConvertTo-Json -Compress))
  [Console]::Out.Flush()

  while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    if ($line.Trim().ToLower() -in @("stop", "quit", "exit")) { break }
  }
} catch {
  $errPayload = @{
    type = "sapi_error"
    message = $_.Exception.Message
  } | ConvertTo-Json -Compress
  [Console]::Out.WriteLine($errPayload)
  [Console]::Out.Flush()
  exit 1
} finally {
  if ($recognizer) {
    try { $recognizer.RecognizeAsyncCancel() } catch {}
    try { $recognizer.Dispose() } catch {}
  }
}
