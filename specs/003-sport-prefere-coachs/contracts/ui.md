# Contrat UI — Sport privilégié et coach course à pied (V1)

## Questionnaire d'accueil

| Sport choisi (étape « Toi ») | Étapes suivantes | Étape exclue |
|---|---|---|
| 🚴 Vélo | Ton vélo → Ta semaine → Ton objectif → Tes courses | — |
| 🏊🚴🏃 Triathlon | Ton vélo → Ta semaine → Ton objectif → Tes allures (chrono run ou VMA, 400 m ou CSS) → Ta course A | — |
| 🏃 Trail / Running | Ta course à pied (niveau, VMA ou chrono ou « je ne sais pas », volume/semaine, terrain) → Ta semaine (jours + durée max de la sortie longue) → Ta course (5 km, 10 km, semi, marathon, trail + D+) | vélo, FTP, équipement vélo, objectif FTP |
| 🏊 Natation eau libre | Ta nage (400 m ou CSS ou « je ne sais pas », séances bassin / eau libre par semaine, taille du bassin, combinaison) → Ta semaine → Ta course (distance eau libre, date) | idem |

- Compteur « Étape n sur N » recalculé selon le sport.
- Bouton « Pas de course prévue » : run → plan d'entretien 10 km sans date ; swim → plan CSS d'entretien.
- Fin : la présentation des fonctionnalités montre d'abord celles du sport (run : plan qui s'adapte, analyse après chaque sortie, prédicteur ; swim : « Comprendre la séance »).

## Profil › Réglages

- « Sport privilégié » : 4 choix. Changer → fenêtre « Il manque N infos pour ce sport » (étapes manquantes seulement) → « Régénérer mon plan à partir de demain » (historique conservé) ou « Annuler ».

## Fiche séance run (calendrier, accueil)

- En-tête : nom, durée, distance estimée, allures cibles par bloc (`4'05–4'15 /km`) ou FC pour les montées trail.
- Si recalée : pastille « Recalée » + motif court.
- Boutons : « Envoyer sur ma montre » (via Intervals.icu si connecté, sinon téléchargement `.fit`) ; « Comment ça s'est passé ? » (RPE 1–10, case « douleur »).

## Analyse de course (fiche séance réalisée)

Ordre d'affichage :
1. Verdict (icône + titre) : ✅ Réussie / ⚡ Trop rapide / 🐢 Trop lente / ◐ Incomplète / ↔ Sortie libre.
2. Conseil (1–2 phrases) ; mention discrète « conseil du coach IA » ou rien si conseil type.
3. Tableau des blocs : cible · réalisé · écart (vert / orange / rouge).
4. Régularité des fractions, dérive cardiaque (si calculable), temps par zone.
5. Données manquantes : « Sans FC : analyse sur l'allure seule ».
6. Prédicteur mis à jour : « 10 km : 41'20 (−15 s) · objectif 40'00 ».

Sortie non rattachée : bandeau « Cette sortie correspond à ta séance du jour ? » [Oui] [Sortie libre].

## Recalage

- Bandeau sur l'accueil le jour du recalage : « Semaine recalée : volume −10 % (2 séances très dures). » [Voir] [Annuler].
- « Voir » : liste avant → après par séance.
- « Annuler » : restaure la semaine, bandeau « Recalage annulé ».
- Historique dans Profil › Mon plan › « Recalages ».
