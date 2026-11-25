# Design system UI — Ty sy Nday Business

## Portée

Ce document décrit les tokens proposés et les règles visuelles des composants partagés.
`client/src/styles/design-tokens.css` est volontairement créé sans être importé. Cette
étape ne modifie aucun écran, comportement métier, appel API, `id`, `name`, état `View`
ou routing.

## Audit des styles actuels

Audit en lecture seule de `theme.css`, `index.css`, `App.css`, `console-redesign.css`,
`agent-portal-polish.css`, `dashboard-brand.css` et `components/ui/ui.css`.

Le relevé des feuilles globales et UI trouve 697 valeurs littérales de couleur, 59 tailles
de police, 109 valeurs de margin, 198 de padding, 47 de gap, 60 rayons, 147 ombres et
24 niveaux de z-index. Les couleurs et ombres comprennent des éléments décoratifs ou
spécifiques à certaines surfaces ; elles ne doivent pas toutes devenir des tokens sémantiques.

Les principales incohérences sont les palettes de marque et les rôles neutres redéfinis
entre `theme.css` et `.app-shell` dans `console-redesign.css`, plusieurs palettes sombres,
des tailles de texte parfois inférieures à 14px, des espacements au pixel près et des rayons
variant de 4px à 999px.

## Polices et tailles

`client/index.html` charge actuellement Archivo en largeur 125 aux graisses 800 et 900,
Allura 400 et Poppins 400, 500, 600 et 700.

**Les graisses 800 et 900 s’appliquent uniquement à Archivo.** Archivo 800 sert aux titres,
Archivo 900 à la marque. **Poppins est limité aux graisses 400 à 700** : 400 régulier,
500 moyen, 600 semi-gras et 700 gras. Allura 400 reste décorative. Aucun autre fichier de
polices ni poids n’est ajouté.

Échelle typographique : micro-label 12px, puis 14, 16, 18, 20, 24, 32, 40 et 48px.
Le texte courant est d’au moins 14px, généralement 16px. Interligne courant 1.5, compact
1.35 et titres 1.15.

**Exception micro-labels :** 12px est permis pour l’information secondaire dense (tableaux,
indicateurs et dashboards), avec un contraste d’au moins 4.5:1. Cette exception ne s’applique
pas aux labels de formulaire ni aux textes explicatifs. Sous 12px, le contenu doit être
strictement décoratif et non informatif.

## Rôles des neutres

| Token | Valeur | Usage recommandé |
|---|---|---|
| neutral-50 | `#FAF9FC` | Fond de page |
| neutral-100 | `#F2F0F7` | Surface secondaire, fonds doux |
| neutral-200 | `#E6E2EF` | Séparateurs décoratifs (`--border-subtle`) |
| neutral-300 | `#D0C9DE` | États désactivés et décoration non informative |
| neutral-400 | `#AEA4BC` | Décoration uniquement ; jamais de texte informatif |
| neutral-500 | `#746A87` | Micro-label ou texte secondaire seulement si le contraste sur la surface réelle est ≥4.5:1 |
| neutral-600 | `#625A73` | Texte secondaire courant |
| neutral-700 | `#4D455D` | Texte courant et contenu informatif |
| neutral-800 | `#342E43` | Texte fort et titres |
| neutral-900 | `#211B2E` | Texte principal et titres principaux |

Les neutres 300 et 400 ne sont pas des couleurs de texte informatif. Le neutre 400 est
réservé à la décoration, même si sa taille ou sa graisse est augmentée.

## Bordures

- `--ds-border-control` est réservé aux contours d’inputs, selects et cases à cocher.
  Son contraste visuel vise au moins 3:1 avec la surface adjacente.
- `--ds-border-subtle` sert aux séparateurs et contours décoratifs ; il ne doit pas être
  l’unique indication visuelle d’un contrôle interactif.
- Le mode sombre définit aussi `--ds-border-control` et `--ds-border-subtle` séparément.

## Couleurs et contraste

Le primaire violet `#7553E8` reprend le thème console récent. Le rose et le bleu saturés
restent décoratifs. Le bouton `.auth-submit` utilise `--ds-gradient-action`, conçu pour
conserver un contraste AA sur toute sa longueur dans les deux thèmes.

| Paire testée | Contraste | Résultat |
|---|---:|---|
| Primaire `#7553E8` / blanc | 5.05:1 | AA texte |
| Survol primaire `#6844D6` / blanc | 6.20:1 | AA texte |
| Secondaire `#9B43B2` / blanc | 5.47:1 | AA texte |
| `--ds-gradient-action` / blanc (normal, survol, actif, focus) | ≥4.69:1 | AA texte, deux thèmes |
| Texte désactivé / surface atténuée | ≥5.75:1 | AA texte, deux thèmes |
| Texte secondaire `#625A73` / canvas `#FAF9FC` | 6.20:1 | AA texte |
| Neutre-500 `#746A87` / canvas `#FAF9FC` | 4.82:1 | AA texte |
| Bordure de contrôle `#9389A6` / blanc | 3.30:1 | Seuil non-textuel |
| Bordure sombre `#766C85` / surface `#211B2E` | 3.37:1 | Seuil non-textuel |
| Texte principal sombre `#F7F4FC` / canvas `#15121D` | 16.99:1 | AA texte |
| Texte secondaire sombre `#C7BED7` / canvas `#15121D` | 10.36:1 | AA texte |

Les paires sémantiques succès, erreur, alerte et info atteignent au minimum 5.85:1 sur
leurs fonds clairs et 6.71:1 sur leurs fonds sombres. Tout usage sur une autre surface
doit être vérifié à nouveau.

## Mode sombre

Le sélecteur reste `.app-shell.theme-dark`, déjà utilisé par l’application. Les tokens
assombrissent les surfaces, éclaircissent le texte et les couleurs sémantiques, et gardent
des bordures de contrôle distinctes des séparateurs subtils.

`--gradient-brand`, `--color-primary-pink` et `--color-primary-blue` restent identiques
en mode sombre. Ils sont réservés à un usage décoratif ; ils ne sont pas des couleurs
garanties pour du texte informatif ou une action nécessitant un contraste AA.

## Espacements, rayons, ombres et couches

- Espacements en multiples de 4px, de 4px à 64px, avec des étapes usuelles de 8, 12, 16,
  20, 24, 32, 40 et 48px.
- Rayons : 4, 8, 12, 16, 24px et pilule. Contrôles 12px, cartes 16px, modales 24px.
- Ombres : trois niveaux d’élévation et un niveau d’action ; couleurs adaptées au thème.
- Z-index : base 0, sticky 20, menu 100, backdrop 300, modal 400, toast 500, tooltip 600.
- Animations : rapide 160ms, standard 220ms, lente 300ms ; respecter
  `prefers-reduced-motion`.

## Composants UI

- **Button** — primary, secondary, ghost et danger ; cible d’au moins 44px ; états hover,
  focus visible, active, disabled et loading. Garder les props et comportements existants.
- **Input** — hauteur minimale 44px, label d’au moins 14px, hint et erreur visibles,
  bordure `--ds-border-control`, focus et états invalid/disabled contrastés ; conserver
  la bascule actuelle du mot de passe.
- **Select** — mêmes dimensions, contrastes et états que Input ; garder les options et
  valeurs actuelles.
- **Checkbox** — styliser les contrôles natifs existants ; label cliquable, cible de 44px
  et focus clavier visible. Ne pas modifier `id`, `name` ou valeur.
- **Modal** — surface, overlay, rayon 24px et couches cohérentes en clair/sombre ;
  conserver fermeture Échap, clic extérieur et gestion de focus existants.
- **Badge** — tons neutre, succès, alerte, erreur et info ; texte 14px par défaut.
  Réserver 12px aux micro-labels denses et contrastés.
- **Table** — en-têtes et cellules lisibles, séparateurs visibles, survol discret et
  défilement horizontal sur petit écran ; conserver des zones d’action accessibles.
- **Card** — surface du thème, rayon 16px, bordure subtile et ombre légère, avec variante
  sans ombre.
- **Toast / Alert** — couleurs sémantiques et texte contrasté ; préserver événements,
  durée d’affichage et comportement actuel des erreurs.
- **EmptyState** — icône décorative, titre, description et action avec hiérarchie claire.
- **Pagination** — boutons de 44×44px minimum, focus visible, page courante et états
  désactivés clairement identifiables.

## Compatibilité et alias progressifs

Le CSS prévoit des alias historiques afin de migrer les composants par étapes. Les règles
locales à `.app-shell` dans `console-redesign.css` peuvent toutefois avoir priorité : elles
ne sont ni supprimées ni remplacées par cette étape. Les composants migrés pourront utiliser
directement les tokens `--ds-*`, puis les anciennes déclarations pourront être retirées dans
une étape approuvée séparément.

| Ancienne variable | Alias proposé |
|---|---|
| `--color-primary-violet` | `--ds-color-brand-primary` |
| `--color-primary-pink` / `--color-primary-blue` | `--ds-color-brand-pink` / `--ds-color-brand-blue`, décoratifs et identiques en sombre |
| `--gradient-brand` | `--ds-gradient-brand`, décoratif et identique en sombre |
| `--color-text-dark` / `--color-text-muted` | `--ds-color-text-primary` / `--ds-color-text-secondary` |
| `--color-bg` / `--color-bg-soft` | `--ds-color-surface` / `--ds-color-canvas` |
| `--color-border` | `--ds-border-subtle` ; contrôles vers `--ds-border-control` |
| `--color-success`, `--color-error`, `--color-warning`, `--color-info` et leurs variantes `-soft` | Tokens sémantiques `--ds-color-*` correspondants |
| `--font-display`, `--font-body`, `--font-script` | `--ds-font-display`, `--ds-font-body`, `--ds-font-script` |
| `--text-body`, `--text-small`, `--text-caption` | `--ds-font-size-body`, `--ds-font-size-sm`, `--ds-font-size-micro` |
| `--text-h1`, `--text-h2`, `--text-h3`, `--leading-body` | `--ds-font-size-h1/h2/h3`, `--ds-line-height-body` |
| `--space-1/2/3/4/5/6/8/10/12/16` | `--ds-space-1/2/3/4/5/6/8/10/12/16` |
| `--radius-sm/md/lg`, `--radius-12/16/24/full` | `--ds-radius-sm`, `--ds-radius-control`, `--ds-radius-card`, `--ds-radius-control/card/modal/pill` |
| `--shadow-soft/card/button` | `--ds-shadow-1/2/action` |
| `@theme --color-brand-pink/violet/blue/dark/soft` | `--ds-color-brand-pink`, `--ds-color-brand-primary`, `--ds-color-brand-blue`, `--ds-color-text-primary`, `--ds-color-canvas` |

### Résultats du grep des usages

Le grep des références `var(--...)` dans les fichiers CSS, TSX et TS du client trouve :

- Espacements : `--space-2`, `--space-3`, `--space-4`, `--space-6`, `--space-12`.
- Rayons : `--radius-12`, `--radius-16`, `--radius-24`, `--radius-full`,
  `--radius-md`, `--radius-lg`.
- Ombres : `--shadow-soft`, `--shadow-card`, `--shadow-button`.
- Tailles de texte : `--text-body`, `--text-small`, `--text-caption`,
  `--text-h1`, `--text-h2`, `--text-h3`.

Tous ces usages ont un token correspondant dans le nouveau fichier. `--radius-md` et
`--radius-lg` étaient utilisés mais n’avaient aucune définition trouvée dans le projet ;
les alias ajoutés les relient respectivement au rayon contrôle (12px) et au rayon carte
(16px). `--space-1`, `--space-8` et `--space-16` existent dans l’ancienne feuille de thème,
mais aucune référence `var()` à ces trois alias n’a été trouvée ; ils restent définis pour
la compatibilité et les usages futurs.

## Ordre de migration ultérieure

1. Tokens, puis composants UI partagés.
2. Navigation et structure commune, puis authentification et pages publiques.
3. Pages agent : tableau de bord, rapports, catalogue/marketplace, prospects/collaboration,
   profil/paramètres, portefeuille/abonnement, communauté/messages.
4. Pages admin : tableau de bord, produits/marketplace, prospects/collaboration/contrats,
   rapports, retraits/abonnements/candidatures, paramètres/sécurité/communauté.
5. Vérifications clair/sombre, responsive, clavier, contrastes et build à chaque lot.
