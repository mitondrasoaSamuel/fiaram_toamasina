-- Clôture d'un événement : nom, remarque facultative et signature.
ALTER TABLE `Evenement`
  ADD COLUMN `clotureNom` VARCHAR(160) NULL,
  ADD COLUMN `clotureRemarque` VARCHAR(500) NULL,
  ADD COLUMN `clotureSignature` MEDIUMBLOB NULL;
