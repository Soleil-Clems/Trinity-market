import NouveauMotDePasse from '@/features/auth/NouveauMotDePasse';

export default function Reinitialiser() {
  return (
    <NouveauMotDePasse
      titre="Nouveau mot de passe"
      intro="Choisissez votre nouveau mot de passe. Vos autres sessions seront fermées par sécurité."
      bouton="Enregistrer le mot de passe"
      succes="Mot de passe enregistré. Vous pouvez vous connecter."
    />
  );
}
