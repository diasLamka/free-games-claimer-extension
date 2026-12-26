# Verifier l'appli sur un VRAI telephone, par adb (voir android/README.md, "Verifier un telephone").
#
#   android\tools\phone-check.cmd                                  # double-clic : le telephone est deja connecte
#   powershell -File android\tools\phone-check.ps1 -Connect 192.168.1.20:37215   # adb sans fil : l'adresse de "Debogage sans fil"
#   powershell -File android\tools\phone-check.ps1 -Pair 192.168.1.20:41234 -PairCode 123456 -Connect 192.168.1.20:37215   # la premiere fois
#       (-Pair : l'adresse du dialogue "Appairer avec un code" ; -Connect : celle de l'ecran principal "Debogage sans fil". Deux ports differents.)
# adb n'a pas a etre dans le PATH : le script le retrouve, ou propose de telecharger les platform-tools de Google.
#   powershell -File android\tools\phone-check.ps1 -Serial R5CT1234ABC           # plusieurs appareils branches
#
# Ce que le script fait : LIRE, et prendre une capture. Il n'installe rien, ne desinstalle rien, n'efface aucune donnee, ne change aucun
# reglage. Au plus : il ouvre l'appli, depose une capture dans /sdcard le temps de la copier, puis la supprime.
# (A l'inverse de emulateur.ps1 : celui-la installe l'appli de test, et ne doit jamais viser un vrai telephone.)
#
# Ce qu'il rassemble, dans le dossier fgc-check-<date> :
#   rapport.txt  version de l'appli, etat de la batterie, ce que le planificateur d'Android sait de la veille (contraintes,
#                tranche de veille, optimisation de batterie), puis le journal de l'appli.
#   ecran.png    la capture de ce que le telephone affiche au moment de l'appui sur Entree.
#   ecran.xml    le texte de ce qui est affiche, pour retrouver les pastilles-lettre ("W") sans avoir a lire l'image.
# Aucune cle, aucun jeton ni lien de webhook : ils sont masques dans le rapport (et l'appli ne les met pas dans son journal).
# L'ecran et le journal montrent TES jeux : relis avant de partager, et garde ecran.png pour toi si tu preferes.
param(
    [string]$Pair = '',
    [string]$PairCode = '',
    [string]$Connect = '',
    [string]$Serial = '',
    [string]$Package = 'io.github.diaslamka.freegames',
    [string]$Out = '',
    [switch]$NoPrompt
)

$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }

# ------------------------------------------------------------------ adb

function Find-Adb {
    $found = Get-Command adb -ErrorAction SilentlyContinue
    if ($found) { return $found.Source }
    $roots = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT)
    if ($env:USERPROFILE) { $roots += (Join-Path $env:USERPROFILE 'android-dev\sdk') }   # celui d'emulateur.ps1
    if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA 'Android\Sdk') }       # celui d'Android Studio
    foreach ($r in $roots) {
        if (-not $r) { continue }
        foreach ($name in 'adb.exe', 'adb') {
            $p = Join-Path (Join-Path $r 'platform-tools') $name
            if (Test-Path $p) { return $p }
        }
    }
    return $null
}

$adb = Find-Adb
if (-not $adb -and $env:USERPROFILE) {
    # Pas d'adb : les platform-tools de Google (une dizaine de Mo, rien a installer), dans le dossier de emulateur.ps1.
    $sdk = Join-Path $env:USERPROFILE 'android-dev\sdk'
    Write-Host "adb est introuvable sur ce PC."
    $answer = if ($NoPrompt) { 'n' } else { Read-Host "Telecharger les platform-tools d'Android (dl.google.com) dans $sdk\platform-tools ? (o/N)" }
    if ($answer -match '^[oOyY]') {
        try {
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            $ProgressPreference = 'SilentlyContinue'
            New-Item -ItemType Directory -Force -Path $sdk | Out-Null
            $zip = Join-Path ([IO.Path]::GetTempPath()) 'platform-tools-latest-windows.zip'
            Invoke-WebRequest -UseBasicParsing -Uri 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' -OutFile $zip
            Expand-Archive -Force -Path $zip -DestinationPath $sdk
            Remove-Item $zip -ErrorAction SilentlyContinue
            $adb = Find-Adb
        } catch { Write-Host "Le telechargement a echoue : $($_.Exception.Message)" }
    }
}
if (-not $adb) {
    Write-Host "adb est introuvable. Il vient avec les 'platform-tools' d'Android :"
    Write-Host "  https://developer.android.com/tools/releases/platform-tools  (decompresse-les, puis relance avec adb dans le PATH)"
    Write-Host "  ou lance emulateur.ps1 une fois : il installe un SDK dans %USERPROFILE%\android-dev\sdk, que ce script retrouve."
    exit 2
}

if ($Pair) {
    if (-not $PairCode -and -not $NoPrompt) { $PairCode = Read-Host "Code d'appairage a 6 chiffres (affiche sur le telephone)" }
    Write-Host "adb pair $Pair"
    (& $adb pair $Pair $PairCode 2>&1) | ForEach-Object { Write-Host "  $_" }
}

if ($Connect) {
    Write-Host "adb connect $Connect"
    (& $adb connect $Connect 2>&1) | ForEach-Object { Write-Host "  $_" }
}

# Les appareils : "serie  device|unauthorized|offline ...".
$devices = @()
foreach ($line in (& $adb devices -l 2>&1 | ForEach-Object { "$_" })) {
    if ($line -match '^(\S+)\s+(device|unauthorized|offline)\b(.*)$') {
        $devices += [pscustomobject]@{ Serial = $Matches[1]; State = $Matches[2]; Info = $Matches[3].Trim() }
    }
}
if ($Serial) { $devices = @($devices | Where-Object { $_.Serial -eq $Serial }) }

if ($devices.Count -eq 0) {
    Write-Host "Aucun telephone connecte a adb."
    Write-Host "  Sur le telephone : Parametres > Options pour les developpeurs > Debogage sans fil, active-le."
    Write-Host "  1. Touche 'Appairer l'appareil avec un code' : une adresse (ex. 192.168.1.20:41234) et un code a 6 chiffres s'affichent."
    Write-Host "  2. Ferme ce dialogue : l'ecran principal affiche une AUTRE adresse (ex. 192.168.1.20:37215)."
    Write-Host "  Puis relance, avec le dialogue d'appairage ENCORE OUVERT :"
    Write-Host "    phone-check.ps1 -Pair <adresse du dialogue> -PairCode <code> -Connect <adresse de l'ecran principal>"
    Write-Host "  (l'appairage ne se fait qu'une fois ; ensuite -Connect suffit)."
    exit 1
}
$usable = @($devices | Where-Object { $_.State -eq 'device' })
if ($usable.Count -eq 0) {
    Write-Host "Le telephone est la, mais adb n'a pas le droit de lui parler ($($devices[0].State))."
    Write-Host "  Regarde l'ecran du telephone : accepte 'Autoriser le debogage USB / sans fil depuis cet ordinateur'."
    exit 1
}
if ($usable.Count -gt 1) {
    Write-Host "Plusieurs appareils : choisis-en un avec -Serial."
    $usable | ForEach-Object { Write-Host "  $($_.Serial)  $($_.Info)" }
    exit 1
}
$serial = $usable[0].Serial

function Adb { & $adb -s $serial @args 2>&1 | ForEach-Object { "$_" } }
function Sh { Adb shell @args }

# ------------------------------------------------------------ le rapport

if (-not $Out) { $Out = Join-Path (Get-Location) ("fgc-check-" + (Get-Date -Format 'yyyyMMdd-HHmmss')) }
New-Item -ItemType Directory -Force -Path $Out | Out-Null

$report = New-Object System.Text.StringBuilder
function Say([string]$text = '') { [void]$report.AppendLine($text) }
function Section([string]$title) { Say ''; Say "== $title" }

# Ce qui ne doit jamais sortir d'ici : une cle, un jeton, un lien de webhook ou de bot. L'appli ne les ecrit pas dans son journal ;
# ceci est la ceinture, par-dessus les bretelles.
function Mask([string]$text) {
    $text = [regex]::Replace($text, '(?i)\b(key|apikey|api_key|token|secret|password|auth\w*|code|hotte)=[^&\s"'']+', '$1=***')
    $text = [regex]::Replace($text, '(?i)Bearer\s+[A-Za-z0-9._~+/=-]+', 'Bearer ***')
    $text = [regex]::Replace($text, '(?i)https?://(?:\w+\.)?(?:discord(?:app)?\.com/api/webhooks|api\.telegram\.org/bot)\S*', '<lien masque>')
    return $text
}

Say "Controle du telephone -- $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Say "adb : $((& $adb version 2>&1 | Select-Object -First 1))"

Section 'telephone'
Say "appareil : $serial  $($usable[0].Info)"
foreach ($p in 'ro.product.manufacturer', 'ro.product.model', 'ro.build.version.release', 'ro.build.version.sdk') {
    Say ("{0} = {1}" -f $p, ((Sh getprop $p) -join ' ').Trim())
}

Section "appli ($Package)"
$pkg = Sh dumpsys package $Package
if (-not ($pkg | Select-String -SimpleMatch 'versionName')) {
    Say "NON INSTALLEE sur ce telephone."
} else {
    $pkg | Select-String -Pattern '^\s*(versionCode|versionName|firstInstallTime|lastUpdateTime|installerPackageName)=' |
        Select-Object -First 8 | ForEach-Object { Say ($_.Line.Trim()) }
}

Section 'batterie'
Sh dumpsys battery | Select-String -Pattern '^\s*(AC powered|USB powered|Wireless powered|status|level|scale|present):' | ForEach-Object { Say ($_.Line.Trim()) }
Say ("economiseur de batterie (low_power) = {0}" -f ((Sh settings get global low_power) -join ' ').Trim())
Say ("tranche de veille (standby bucket) = {0}" -f ((Sh am get-standby-bucket $Package) -join ' ').Trim())
$idle = Sh dumpsys deviceidle whitelist | Select-String -SimpleMatch $Package
if ($idle) { Say "optimisation de batterie : l'appli en est EXEMPTEE ($($idle[0].Line.Trim()))" } else { Say "optimisation de batterie : l'appli y est soumise (normal)" }

Section 'planificateur (travaux de l appli)'
# D'abord le dump filtre sur l'appli (Android 9+), a defaut le dump entier.
$jobs = Sh dumpsys jobscheduler $Package
# Un travail s'ecrit "JOB #u0a12/3:" jusqu'a Android 13, "JOB <espace de noms>:#u0a12/3:" a partir d'Android 14.
$jobLine = '^\s*JOB\s+\S+:\s'
if (-not ($jobs | Select-String -Pattern $jobLine)) { $jobs = Sh dumpsys jobscheduler }
$blocks = @(); $current = $null
foreach ($l in $jobs) {
    if ($l -match $jobLine) {
        if ($null -ne $current) { $blocks += , $current }
        $current = New-Object System.Collections.Generic.List[string]
    }
    if ($null -ne $current -and $current.Count -lt 40) { $current.Add($l) }   # (un bloc vide est "faux" en PowerShell)
}
if ($null -ne $current) { $blocks += , $current }
# Pas de pipeline ici : il deroulerait chaque bloc en lignes.
$ours = New-Object System.Collections.ArrayList
foreach ($b in $blocks) { if ($b.Count -gt 0 -and $b[0].Contains($Package)) { [void]$ours.Add($b) } }
if ($ours.Count -eq 0) {
    # Pas de bloc reconnu : le format du dump change d'une version et d'une marque a l'autre. Les lignes brutes qui nomment l'appli
    # valent mieux qu'un "rien" : c'est ce que le planificateur en dit vraiment.
    $raw = @($jobs | Select-String -SimpleMatch $Package | ForEach-Object { $_.Line.Trim() } | Select-Object -First 30)
    if ($raw.Count -eq 0) { Say "aucune ligne du planificateur ne nomme l'appli." }
    else { Say "(format non reconnu : lignes brutes qui nomment l'appli)"; $raw | ForEach-Object { Say "  $_" } }
}
foreach ($b in $ours) {
    Say $b[0].Trim()
    $b | Select-String -Pattern 'Required constraints|Satisfied constraints|Unsatisfied constraints|Tracking|Enqueue time|Run time|Minimum latency|Backoff|Periodic|Standby bucket' |
        ForEach-Object { Say ("  " + $_.Line.Trim()) }
}

# ------------------------------------------------ l'ecran, puis le journal

Say ''
Sh monkey -p $Package -c android.intent.category.LAUNCHER 1 | Out-Null
if (-not $NoPrompt) {
    Write-Host ''
    Write-Host "L'appli est ouverte sur le telephone. Va a l'ecran ou le probleme se voit (Butin, Accueil, Souhaits...)."
    Write-Host "Pour voir les jaquettes se charger : touche 'Verifier maintenant' et attends une minute."
    Read-Host "Quand c'est a l'ecran, appuie sur Entree" | Out-Null
}

$remotePng = '/sdcard/fgc-check.png'; $remoteXml = '/sdcard/fgc-check.xml'
Sh screencap -p $remotePng | Out-Null
Adb pull $remotePng (Join-Path $Out 'ecran.png') | Out-Null
Sh uiautomator dump $remoteXml | Out-Null
Adb pull $remoteXml (Join-Path $Out 'ecran.xml') | Out-Null
Sh rm -f $remotePng $remoteXml | Out-Null

Section "ecran : cases a lettre (une jaquette absente s'affiche en une seule lettre)"
$xmlPath = Join-Path $Out 'ecran.xml'
if (Test-Path $xmlPath) {
    try {
        $xml = [xml](Get-Content -Raw -Encoding UTF8 $xmlPath)
        # La lettre d'une jaquette est dans l'arbre meme quand l'image la recouvre : une jaquette chargee ajoute un frere a cette lettre
        # (la vue de l'image), une jaquette absente la laisse seule dans sa case.
        $letters = @($xml.SelectNodes('//node') | Where-Object { $_.text -cmatch '^[A-Z?]$' })
        $without = @($letters | Where-Object { $_.ParentNode.ChildNodes.Count -le 1 })
        Say ("{0} case(s) a lettre, dont {1} SANS jaquette." -f $letters.Count, $without.Count)
        foreach ($n in $without) {
            # Le titre du jeu : le texte le plus proche dans la meme ligne de l'arbre (le frere de la case, ou son voisin).
            $row = $n.ParentNode.ParentNode
            $name = @($row.ChildNodes | Where-Object { $_.text -and $_.text.Length -gt 3 } | ForEach-Object { $_.text }) -join ' | '
            Say ("  SANS jaquette : [{0}] {1}   {2}" -f $n.text, $n.bounds, $name)
        }
        foreach ($n in ($letters | Where-Object { $_.ParentNode.ChildNodes.Count -gt 1 })) { Say ("  avec jaquette : [{0}] {1}" -f $n.text, $n.bounds) }
    } catch { Say "ecran.xml illisible : $($_.Exception.Message)" }
} else {
    Say "pas de dump de l'ecran (certains ecrans le refusent) : regarde ecran.png."
}

Section "journal de l'appli"
$pid1 = ((Sh pidof $Package) -join ' ').Trim()
if ($pid1 -match '^\d+') {
    $log = Sh logcat -d -v threadtime --pid ($pid1 -split '\s+')[0]
    Say "(filtre sur le processus $pid1 : rien d'une autre appli)"
} else {
    $log = Sh logcat -d -v threadtime | Select-String -Pattern ([regex]::Escape($Package) + '|\bFGC\b') | ForEach-Object { $_.Line }
    Say "(l'appli ne tourne pas : seules les lignes qui la nomment sont gardees)"
}
$log = @($log | Select-Object -Last 400)
if ($log.Count -eq 0) { Say "(rien dans le journal)" }
foreach ($l in $log) { Say $l }

$text = Mask $report.ToString()
[IO.File]::WriteAllText((Join-Path $Out 'rapport.txt'), $text, (New-Object Text.UTF8Encoding($false)))

Write-Host ''
Write-Host "Termine. Dossier : $Out"
Write-Host "  rapport.txt  -> colle-le dans la conversation"
Write-Host "  ecran.png    -> envoie-le si tu veux bien (il montre tes jeux)"
Write-Host "Et dans l'appli : Reglages > Sante > Partager le diagnostic, a coller aussi."
