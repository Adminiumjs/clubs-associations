import type { Draft } from "../drafts.ts";

/** Stands on top of every French draft, and goes when somebody has checked it. */
const SAMPLE = "EXEMPLE, à faire vérifier par un·e juriste. Supprimez cette ligne quand c’est fait.";

const NOTICE = `
${SAMPLE}

{club_name}
{street}
{zip} {town}

Téléphone : {phone}
E-mail : {email}

## Qui représente l’association
[Les membres du bureau qui peuvent signer ensemble pour l’association, avec leur nom complet et leur fonction.]

## Registre
Déclarée auprès de [préfecture ou tribunal qui tient le registre], numéro [numéro, en France celui du RNA].
[Une association qui n’est dans aucun registre supprime la ligne du dessus et écrit à la place qu’elle est une association non déclarée.]

## Numéros fiscaux
[Numéro de TVA, si l’association en a un.]
[Seulement en Allemagne : le numéro d’identification économique (Wirtschafts-Identifikationsnummer), si l’association en a un.]
[Une association qui n’a ni l’un ni l’autre supprime cette partie. Seulement en Allemagne : le numéro fiscal lui-même (Steuernummer) n’a pas sa place ici.]

## Qui répond des textes
[Nom et adresse postale d’une personne, si la page contient aussi des nouvelles ou des comptes rendus.]
[Là où la loi le demande, comme en France : l’hébergeur de la page, avec son adresse et son numéro de téléphone, et le directeur ou la directrice de la publication.]

## Litiges avec les consommateurs
[Si l’association participe à un règlement des litiges devant un organisme pour les consommateurs, et lequel.]
`;

const PRIVACY = `
${SAMPLE}

## Qui est responsable
{club_name}, {street}, {zip} {town}. Téléphone {phone}, e-mail {email}.
[Délégué·e à la protection des données, si l’association doit en avoir : nom et moyen de contact.]

[Pour le bureau : ce texte nomme tout ce que l’application peut garder. Supprimez ce qui concerne une partie que l’association a désactivée : Entraînement, Bénévolat et heures, Assemblée générale, Dons et reçus, Livre de comptes.]

## Quand vous demandez à adhérer
- Ce que vous remplissez, pour vous et pour les autres personnes que vous inscrivez : noms, dates de naissance, adresse, adresse e-mail, téléphone, sections souhaitées, qui paie, et le compte si vous autorisez un prélèvement.
- Ce que nous avons décidé, et quand.

## Ce que nous gardons sur les adhérents
- Nom, date de naissance, adresse, adresse e-mail, téléphone et langue, pour l’adhésion.
- Votre numéro, le type d’adhésion, votre premier jour, vos sections et vos groupes.
- Votre genre, seulement si vous nous le dites. C’est facultatif et cela sert aux chiffres annuels de notre fédération.
- Qui fait partie de votre foyer, et qui paie pour qui.
- Pour un enfant : qui sont ses parents, et le fait que nous l’avons vérifié.
- Le compte d’où viennent les cotisations, à qui il est, et quand et comment vous avez autorisé le prélèvement.
- Pour une cotisation réduite : quel type de justificatif nous avons vu, qui l’a vu, et jusqu’à quand il est valable. Nous ne gardons pas le document.
- Un prix fixé pour vous seulement, avec la raison.
- Une courte note du secrétariat. [Dites à quoi elle sert à l’association, ou supprimez cette ligne.]

Nous en avons besoin pour gérer l’adhésion (article 6, paragraphe 1, point b, du RGPD), sauf ce qui est indiqué comme facultatif (article 6, paragraphe 1, point a). [Dites sans quoi personne ne peut adhérer, par exemple le nom, la date de naissance et l’adresse.]

## Ce qui s’ajoute ensuite
- Factures, paiements, sommes rendues, prélèvements envoyés à la banque et prélèvements rejetés, parce que nous devons tenir nos comptes (article 6, paragraphe 1, point c).
- Les relevés de notre banque : le jour, la somme, ainsi que le nom et le texte que donne la banque, y compris pour des personnes qui ne sont pas adhérentes (article 6, paragraphe 1, point c).
- Le livre de comptes, avec les photos des pièces (article 6, paragraphe 1, point c).
- Les rappels, et ce que le bureau a décidé au sujet des sommes encore dues (article 6, paragraphe 1, point b).
- Qui était à un entraînement, qui n’y était pas, et qui a dit ne pas pouvoir venir. Nous ne gardons aucune raison (article 6, paragraphe 1, point f).
- Le prénom d’une personne invitée à un entraînement et qui n’est encore sur aucune liste (article 6, paragraphe 1, point f).
- Ce pour quoi vous vous êtes inscrit·e comme bénévole, si vous êtes venu·e, et vos heures [seulement si l’association les compte] (article 6, paragraphe 1, point b).
- Pour une réunion : comment vous avez été convoqué·e, si vous avez une voix et, sinon, pourquoi ; qui vote pour vous, si vous êtes venu·e, et de quand à quand (article 6, paragraphe 1, point b).
- Les motions, le procès-verbal, et qui a été élu à quelle fonction. Nous ne gardons pas qui a voté quoi (article 6, paragraphe 1, point b).
- L’annonce de votre départ, qui l’a faite, et la raison si vous en donnez une. Si le bureau met fin à une adhésion : ses raisons (article 6, paragraphe 1, point b).
- Quels e-mails et SMS nous vous avons envoyés, quand, à quelle adresse ou à quel numéro, s’ils sont arrivés, et pourquoi si vous n’en recevez pas (article 6, paragraphe 1, point f).

## Quand vous faites un don
- Votre nom et votre adresse, le jour, la somme ou l’objet, et à quoi il est destiné.
- Le reçu que nous avons émis, parce que le droit fiscal le demande (article 6, paragraphe 1, point c).

## Qui appeler pour un enfant
Seulement si vous nous le dites, pour un groupe : qui appeler et à quel numéro, si l’enfant rentre seul, qui peut venir le chercher, et qui nous l’a dit (article 6, paragraphe 1, point f). Prévenez les personnes que vous indiquez. Chaque consultation est notée, avec le nom de la personne qui a consulté.

## Quand vous travaillez pour l’association
- Quelles tâches, quelles sections et quels groupes vous avez, et de quand à quand.
- Ce que vous avez saisi, contrôlé, confirmé ou annoncé, et quand.
- Si vous travaillez avec des enfants : quand votre extrait de casier judiciaire a été délivré, quand nous l’avons vu, qui l’a vu, et quand nous devons le revoir. Nous ne gardons ni l’extrait ni ce qu’il contient.
[La base juridique de chaque point : par exemple l’accord avec les personnes qui travaillent pour l’association, ou le droit de la protection de l’enfance.]

## Photos
Nous montrons des images d’un·e adhérent·e sur notre site internet, dans la presse ou sur les réseaux sociaux seulement si vous avez dit oui pour cet endroit précis (article 6, paragraphe 1, point a). Nous gardons chaque réponse avec sa date. Pas de réponse, c’est non. Vous pouvez changer chaque réponse à tout moment sur votre page. Ce qui est déjà imprimé reste imprimé. Si une personne qui parle pour un enfant dit non, aucune image n’est montrée, quoi qu’ait dit quelqu’un d’autre. Les autres parents et le secrétariat apprennent ce non.

## Qui voit quoi
- Vous voyez votre propre page. Les parents voient la page de leur enfant jusqu’à ses 18 ans. La personne qui paie voit les factures.
- Le secrétariat voit les adhérents, les familles, les demandes d’adhésion, les départs, les justificatifs, les entraînements, les bénévoles et leurs heures, les réunions, quels e-mails nous avons envoyés, et qui appeler pour un enfant. D’une facture, il voit si elle est payée ; d’un compte, au plus les quatre derniers chiffres.
- La trésorerie voit les noms, les adresses, les familles, les demandes d’adhésion, les départs, les justificatifs, les heures, les factures, les paiements, les dons, les relevés de la banque, le livre de comptes, quels e-mails nous avons envoyés, et les numéros de compte complets.
- Le bureau voit ce que voit le secrétariat, mais pas qui appeler pour un enfant. Il voit aussi les factures, les paiements, les dons et le livre de comptes, mais aucun relevé de la banque et, d’un compte, seulement les quatre derniers chiffres. Votre genre, la note du secrétariat et la raison d’une exclusion restent au secrétariat. Il lit une demande d’adhésion en entier, car il peut en décider. [Si vos statuts confient au bureau le recours contre une exclusion : il lit alors aussi cette raison.]
- Les responsables de section voient leur propre section : nom, année de naissance, numéro de téléphone que vous avez donné pour l’entraînement, réponses sur les photos, entraînements, bénévoles et leurs heures, et qui appeler pour un enfant.
- Les entraîneurs voient seulement leurs propres groupes : nom, année de naissance, numéro de téléphone que vous avez donné pour l’entraînement, réponses sur les photos, qui est venu, et qui appeler pour un enfant.
- La personne chargée de la protection de l’enfance voit qui entraîne quel groupe, et les notes sur les extraits de casier judiciaire. Le bureau et les responsables de section voient seulement jusqu’à quand un extrait est valable.
- Les vérificateurs voient le livre de comptes et ses pièces pour les années qu’ils contrôlent et, des relevés de la banque, seulement le jour et la somme.
[La personne qui installe l’application avec le rôle « Set-up » voit presque tout, y compris les numéros de compte. Retirez-lui ce rôle ensuite, ou nommez-la ici. Dites aussi qui exploite le serveur.]

## Qui d’autre reçoit des données
- La banque, pour prélever les cotisations.
- [Service de paiement, par exemple Stripe ou PayPal], si vous payez une facture en ligne.
- [Fédération régionale] : des chiffres sans noms, une fois par an. [Noms des sportifs pour les licences, si c’est le cas.]
- [Hébergeur], qui exploite les ordinateurs où se trouve cette page, avec un contrat avec nous.
- [Entreprise qui envoie nos e-mails.]
- [Entreprise qui envoie nos SMS, seulement si l’association a activé « SMS : entraînement annulé » dans les réglages.]
- [La personne ou le cabinet qui s’occupe des impôts de l’association, si le livre de comptes lui est transmis.]
- [L’autorité qui tient le registre, si l’association y figure : qui est au bureau.]
[Dites ici si l’un d’eux est hors de l’Union européenne, et sur quelle base.]

## Combien de temps
[Ce sont les durées fournies avec l’application. Le bureau peut changer la plupart d’entre elles dans Adminium, sous « Confidentialité et pages publiques », « Conservation des données ». Changez-les alors ici aussi.]
- Ce que vous avez rempli pour adhérer : 6 mois après notre décision.
- Adresse, date de naissance, genre, adresse e-mail, téléphone et note du secrétariat : 2 ans après votre départ, si plus rien n’est dû et que le bureau a passé les noms en revue.
- Pourquoi une adhésion a pris fin, qui a payé pour vous, et le numéro de téléphone pour l’entraînement : 3 ans après votre dernier jour. Justificatifs, prix fixés pour vous seulement et annonces de départ : 3 ans après ce jour aussi.
- Ce que le bureau a décidé au sujet des sommes encore dues : 3 ans après le jour jusqu’auquel la décision vaut.
- Factures, rappels, paiements, prélèvements avec le numéro de compte, dons, reçus, relevés de la banque et livre de comptes avec ses pièces : 11 ans, pour couvrir 10 années entières. [Vérifiez ce que demande le droit fiscal de votre pays.] Ensuite, les noms sont effacés et les sommes restent.
- Ce qui nous autorise à prélever sur votre compte, avec le numéro de compte : 3 ans après la fin de l’autorisation.
- Qui appeler pour un enfant : 1 mois après que l’enfant a quitté le groupe.
- Qui est venu à un entraînement : 1 an. Le prénom d’une personne invitée : 3 mois.
- Qui s’est inscrit comme bénévole : 1 an. Les heures : 3 ans.
- Qui a été convoqué à une réunion et qui est venu, et les motions : 3 ans après la réunion.
- Notes sur les extraits de casier judiciaire : 3 mois après le dernier jour avec des enfants ou après le jour où l’extrait a expiré.
- Réponses sur les photos : 3 ans après que vous les avez retirées ou après votre départ.
- Qui est le parent de qui, et qui fait partie d’un foyer : 1 an après la fin de ce lien.
- Quels e-mails et SMS nous avons envoyés : 14 mois.
- Ce qui reste : votre nom, votre année de naissance et votre numéro, quand vous étiez adhérent·e et dans quelles sections et quels groupes, les procès-verbaux, et qui a exercé quelle fonction. Vous pouvez vous y opposer. [Décidez si l’association a besoin de tout cela.]

## Ce que garde votre navigateur
- La langue que vous avez choisie, jusqu’à ce que vous vidiez votre navigateur.
- Tant que la page est ouverte dans un onglet : le fait que vous êtes connecté·e, le lien par lequel vous êtes venu·e, et ce que vous avez saisi pour adhérer, mais pas le numéro de compte.
- Pour les personnes qui travaillent pour l’association : un cookie qui les garde connectées, leurs réglages pour certaines pages, et ce qui n’a pas encore pu être envoyé, par exemple qui est venu à un entraînement.
Rien de tout cela ne vous suit. [Si l’association compte les visites, sous « Tracking » dans Adminium : mettez ici le paragraphe qu’Adminium écrit pour cela. Modifiez cette partie si l’association ajoute autre chose.]

## Vos droits
Vous pouvez demander ce que nous gardons sur vous, le faire corriger, effacer ou limiter, vous opposer à son utilisation, et l’emporter. Sur votre page, sous « Moi », vous pouvez le télécharger vous-même. Ce que vous avez accepté, vous pouvez le retirer à tout moment ; cela ne vaut alors plus à partir de ce jour.
Vous pouvez déposer une réclamation auprès de l’autorité de protection des données : [en France la CNIL ; en Allemagne l’autorité de votre Land].
`;

const ACCESS = `
${SAMPLE}

Nous voulons que tout le monde puisse utiliser les pages de l’association {club_name}.

## Ce qui fonctionne
[Seulement ce que quelqu’un de l’association a essayé, par exemple : adhérer, payer une facture et annoncer un départ avec le clavier seul, avec un lecteur d’écran, sur un téléphone ou avec de grands caractères.]

## Ce qui ne fonctionne pas encore
[Ce que l’association sait, par exemple des fichiers PDF ou des images sans description.]

## Comment nous avons vérifié
[Qui a vérifié, comment, et quel jour.]

## Dites-le-nous
Quelque chose ne fonctionne pas pour vous ? Écrivez à {email} ou appelez le {phone}. [En combien de jours l’association répond.]
[Nom de l’organisme qui veille à l’accessibilité, si l’association doit en nommer un.]
`;

/** The space French wants before its marks stays with the word. */
const spaced = (text: string) => text.trim().replace(/ (?=[:;?!»])|(?<=«) /g, "\u00a0");

export const FRENCH: readonly Draft[] = [
  { kind: "legal_notice", language: "fr-FR", body: spaced(NOTICE) },
  { kind: "privacy", language: "fr-FR", body: spaced(PRIVACY) },
  { kind: "accessibility", language: "fr-FR", body: spaced(ACCESS) },
];
