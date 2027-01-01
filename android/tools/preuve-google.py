"""Fabrique les APK de preuve que demande l'Android Developer Console.

Google donne un court texte, a placer dans `assets/adi-registration.properties` d'un APK signe par la cle a
enregistrer. L'appli a deux cles (rotation, voir le README) : un APK de preuve par cle.

    python tools/preuve-google.py <appli.apk> <fichier contenant le texte de Google>

A lancer depuis `android/`. Ecrit dans `dist/` (ignore par git). Ces APK servent a la preuve, jamais aux joueurs.
"""
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ANDROID = Path(__file__).resolve().parent.parent
CLES = (('ancienne', 'keystore.properties', 'SIGNING_ORIGIN_SHA256'), ('nouvelle', 'keystore-next.properties', 'SIGNING_SHA256'))
ENTREE = 'assets/adi-registration.properties'


def outils():
    sdk = os.environ.get('ANDROID_HOME') or os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Android', 'Sdk')
    tous = [d for d in Path(sdk, 'build-tools').iterdir() if re.fullmatch(r'[\d.]+', d.name)]
    return max(tous, key=lambda d: [int(x) for x in d.name.split('.')])


def lance(*args, env=None):
    r = subprocess.run([str(a) for a in args], capture_output=True, text=True, env={**os.environ, **(env or {})})
    if r.returncode:
        sys.exit(f'{Path(args[0]).name} a echoue :\n{r.stdout}{r.stderr}')
    return r.stdout


def proprietes(nom):
    lignes = (ANDROID / 'keystore' / nom).read_text(encoding='utf-8').splitlines()
    return dict(l.split('=', 1) for l in lignes if '=' in l and not l.startswith('#'))


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    apk, texte = Path(sys.argv[1]), Path(sys.argv[2]).read_text(encoding='utf-8-sig').strip()
    if not texte:
        sys.exit('le texte de Google est vide')
    bt, ext = outils(), ('.exe', '.bat') if os.name == 'nt' else ('', '')
    sortie = ANDROID.parent / 'dist'
    sortie.mkdir(exist_ok=True)
    nu, aligne = sortie / 'preuve-nu.apk', sortie / 'preuve-aligne.apk'
    with zipfile.ZipFile(apk) as source, zipfile.ZipFile(nu, 'w') as cible:
        for i in source.infolist():
            if i.filename != ENTREE and not re.fullmatch(r'META-INF/(MANIFEST\.MF|.*\.(SF|RSA|EC|DSA))', i.filename):
                i.extra = b''
                cible.writestr(i, source.read(i))
        cible.writestr(ENTREE, texte, zipfile.ZIP_DEFLATED)
    lance(bt / f'zipalign{ext[0]}', '-f', '-P', '16', '4', nu, aligne)
    workflow = (ANDROID.parent / '.github' / 'workflows' / 'android.yml').read_text(encoding='utf-8')
    for nom, fichier, variable in CLES:
        p = proprietes(fichier)
        final = sortie / f'preuve-google-cle-{nom}.apk'
        # Les mots de passe passent par l'environnement, jamais par la ligne de commande.
        lance(bt / f'apksigner{ext[1]}', 'sign', '--ks', ANDROID / 'keystore' / Path(p['storeFile']).name,
              '--ks-key-alias', p['keyAlias'], '--ks-pass', 'env:PREUVE_KS', '--key-pass', 'env:PREUVE_CLE',
              '--v4-signing-enabled', 'false', '--out', final, aligne,
              env={'PREUVE_KS': p['storePassword'], 'PREUVE_CLE': p['keyPassword']})
        dit = lance(bt / f'apksigner{ext[1]}', 'verify', '--print-certs', final)
        lues = set(re.findall(r'certificate SHA-256 digest: ([0-9a-f]{64})', dit))
        voulue = re.search(rf"{variable}: '([0-9A-F:]+)'", workflow).group(1)
        if lues != {voulue.replace(':', '').lower()}:
            final.unlink()
            sys.exit(f'cle {nom} : empreinte inattendue')
        print(f'{final.name} : {voulue}')
    nu.unlink()
    aligne.unlink()


if __name__ == '__main__':
    main()
