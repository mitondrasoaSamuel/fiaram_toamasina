-- Responsable (vendeur) d'une tranche de billets ; facultatif.
ALTER TABLE `Billet` ADD COLUMN `responsableId` VARCHAR(191) NULL;
CREATE INDEX `Billet_responsableId_idx` ON `Billet`(`responsableId`);
ALTER TABLE `Billet` ADD CONSTRAINT `Billet_responsableId_fkey` FOREIGN KEY (`responsableId`) REFERENCES `Personne`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Cohérence des statuts :
--   • un billet peut être payé (ou consommé) avec seulement un responsable, sans nom d'acheteur ;
--   • un billet peut être consommé AVANT d'être payé, s'il a un acheteur ou un responsable
--     à qui réclamer l'argent.
ALTER TABLE `Billet` DROP CHECK `chk_billet_statut`;
ALTER TABLE `Billet` ADD CONSTRAINT `chk_billet_statut` CHECK (
  (`statut` = 'DISPONIBLE' AND `personneId` IS NULL AND `payeAt` IS NULL AND `consommeAt` IS NULL) OR
  (`statut` = 'RESERVE' AND `personneId` IS NOT NULL AND `payeAt` IS NULL AND `consommeAt` IS NULL) OR
  (`statut` = 'PAYE' AND (`personneId` IS NOT NULL OR `responsableId` IS NOT NULL) AND `payeAt` IS NOT NULL AND `consommeAt` IS NULL) OR
  (`statut` = 'CONSOMME' AND (`personneId` IS NOT NULL OR `responsableId` IS NOT NULL) AND `consommeAt` IS NOT NULL)
);
