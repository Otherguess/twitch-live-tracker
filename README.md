# Twitch Live Tracker

Suivez vos chaînes Twitch depuis la barre d’outils de Brave, Chrome ou Firefox. Le badge indique combien de chaînes sont en direct. Un clic sur l’icône affiche les aperçus, les titres, les jeux et le nombre de spectateurs. Cliquez sur un direct pour le regarder sur Twitch.

## Installation

Les deux fichiers se trouvent dans la section **Assets** de la [dernière release](https://github.com/Otherguess/twitch-live-tracker/releases/latest).

### Brave et Chrome

1. Téléchargez le fichier qui se termine par `-chromium.zip` et décompressez-le dans un dossier que vous pourrez conserver.
2. Ouvrez `brave://extensions` dans Brave ou `chrome://extensions` dans Chrome et activez le **Mode développeur**.
3. Cliquez sur **Charger l’extension non empaquetée** et sélectionnez le dossier qui contient `manifest.json`.

### Firefox pour ordinateur (140 ou version ultérieure)

1. Téléchargez le fichier qui se termine par `-firefox.xpi` et conservez-le tel quel.
2. Ouvrez `about:debugging#/runtime/this-firefox` dans Firefox.
3. Cliquez sur **Charger un module complémentaire temporaire** et sélectionnez le fichier XPI.

Le XPI de cette release est une version de développement non signée. Firefox le charge pour la session en cours. Après un redémarrage, répétez les étapes 2 et 3. [Guide de Mozilla](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)

## Suivre des chaînes

- **Ajouter une chaîne.** Ouvrez l’extension, saisissez son pseudo Twitch ou collez son URL, puis appuyez sur Entrée. Pour ajouter plusieurs chaînes ensemble, ouvrez **Réglages → Chaînes à surveiller**, entrez un pseudo par ligne et cliquez sur **Enregistrer**.
- **Gérer les aperçus.** Utilisez **−** ou **+** sur la carte d’un direct pour replier ou déplier son aperçu. Le bouton **×** retire la chaîne du suivi.
- **Recevoir les alertes.** Activez **Notifications** dans les réglages. Le bouton **Envoyer une notification de test** permet de vérifier que la bannière s’affiche. Sur Mac, les notifications du navigateur doivent être autorisées dans **Réglages Système → Notifications**.
- **Changer de langue.** Le choix **Automatique** suit la langue du navigateur. Les réglages proposent aussi l’anglais, le russe, l’allemand, l’espagnol, le français, le japonais et le portugais du Brésil ou du Portugal.

## Données et fonctionnement

La liste des chaînes et les préférences sont enregistrées dans le profil du navigateur. L’extension interroge `api.ivr.fi` avec les pseudos suivis pour connaître leur statut et charge les images depuis le réseau de diffusion de Twitch. Elle programme une vérification environ toutes les 30 secondes lorsque le navigateur est actif.

## Construire les archives

Depuis la racine du dépôt, exécutez la commande suivante avec Python 3. Elle crée dans le dossier indiqué le ZIP pour Chromium et le XPI pour Firefox, avec leur manifeste respectif.

```sh
python3 package.py ../twitch-live-tracker-build
```
