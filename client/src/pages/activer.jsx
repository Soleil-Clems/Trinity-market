import NouveauMotDePasse from '@/features/auth/NouveauMotDePasse';

export default function Activer() {
  return (
    <NouveauMotDePasse
      titre="Activer mon compte"
      intro="Bienvenue sur Time Manager. Choisissez le mot de passe de votre compte pour commencer à pointer."
      bouton="Activer mon compte"
      succes="Votre compte est activé. Vous pouvez vous connecter."
    />
  );
}
