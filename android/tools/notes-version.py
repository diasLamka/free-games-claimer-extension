# Les nouveautes d'une version, pour le texte de sa publication GitHub (.github/workflows/android.yml) :
#   python3 android/tools/notes-version.py 1.75.0
# Elles viennent de `whats_new_text` (strings.py), deja traduit : l'anglais et le francais se lisent sur la page, toutes les
# langues voyagent dans un commentaire invisible que l'appli lit avant d'installer (WhatsNew.published).
import json, pathlib, re, sys
import xml.etree.ElementTree as ET

sys.stdout.reconfigure(encoding='utf-8', newline='\n')
MAIN = pathlib.Path(__file__).resolve().parent.parent / 'app/src/main'
version = sys.argv[1]
decrite = re.search(r'const val VERSION = "([^"]+)"', next(MAIN.glob('java/**/WhatsNew.kt')).read_text(encoding='utf-8'))[1]
if decrite != version:
    sys.exit(f'WhatsNew.VERSION vaut {decrite}, pas {version} : ecrire `whats_new_text` pour cette version')

def texte(fichier):
    brut = next(s.text for s in ET.parse(fichier).getroot() if s.get('name') == 'whats_new_text')
    return re.sub(r'\\(.)', lambda m: '\n' if m[1] == 'n' else m[1], brut)

def langue(dossier):
    """values -> en, values-fr -> fr, values-b+zh+Hant -> zh-Hant."""
    return dossier.removeprefix('values').removeprefix('-').removeprefix('b+').replace('+', '-') or 'en'

tous = {langue(f.parent.name): texte(f) for f in sorted(MAIN.glob('res/values*/strings.xml'))}
puces = lambda t: re.sub(r'^• ', '- ', t, flags=re.M)
print(f"### What's new\n\n{puces(tous['en'])}\n\n### Quoi de neuf\n\n{puces(tous['fr'])}\n")
print('<!-- whats-new:' + json.dumps(tous, ensure_ascii=False).replace('<', '\\u003c').replace('>', '\\u003e') + ' -->')
