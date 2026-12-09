# GPT Image Studio

Un studio d'images qui tourne sur ton Mac et dessine avec **GPT Image**, sur ton **abonnement ChatGPT**. Pas de clé d'API, pas de carte graphique, rien à configurer.

- **Galerie** de toutes tes générations, avec recherche et favoris.
- **Images de référence** : glisse jusqu'à 6 images (depuis le Finder ou la galerie) dans la barre de saisie pour retoucher, combiner ou t'inspirer.
- **Tableau blanc** : pose tes images sur une toile, relie-les à une bulle de texte, génère, puis enchaîne les retouches.
- **Favoris en un dossier** : filtre « Favorites » puis « Download » pour récupérer tous tes likés dans un `.zip`.
- **Rien ne se perd** : si l'appli s'arrête pendant une génération, l'image revient toute seule dans la galerie.

## Comment ça marche

Chaque image est un court brief envoyé à un agent **Codex** local (`codex exec`). L'agent dessine avec son outil d'image intégré, sur le compte ChatGPT avec lequel tu es connecté. Le studio récupère l'image, la recadre à la taille demandée et la range dans `~/Pictures/HEISS/gptimage`.

## Démarrer

Il te faut [Node.js](https://nodejs.org) 20.9 ou plus récent, et [Codex](https://github.com/openai/codex) connecté à ton compte ChatGPT :

```sh
codex login
npm install
npm start        # ouvre le studio sur http://localhost:8799
```

Pour développer : `npm run dev` (Vite sur 5173 + serveur sur 8799), puis `npm test`.

## Basé sur HEISS UI

Ce projet est construit à partir de [HEISS UI](https://github.com/tristmeister/HEISS-UI) de Leander de Buhr (lui-même basé sur J-AI Studio), sous licence MIT. On en garde l'interface, la galerie, Hidden et le gestionnaire de références. On remplace ComfyUI par GPT Image, et on ajoute le tableau blanc, la récupération des images et l'export des favoris. Le moteur ComfyUI d'origine est toujours là (`npm run dev:comfy`, `npm run start:comfy`), mais ce studio est pensé pour GPT Image.

Les mises à jour automatiques suivent les releases de **ce** dépôt, jamais celles de HEISS UI.

Le README d'origine est dans [docs/HEISS-UI-README.md](./docs/HEISS-UI-README.md). Licence : [MIT](./LICENSE).
