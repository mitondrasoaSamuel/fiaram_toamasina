-- DropForeignKey
ALTER TABLE `Versement` DROP FOREIGN KEY `Versement_operationId_fkey`;

-- AddForeignKey
ALTER TABLE `Versement` ADD CONSTRAINT `Versement_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `Operation`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Un versement est soit importé (sans opération), soit lié à une opération de caisse.
ALTER TABLE `Versement` ADD CONSTRAINT `chk_versement_origine` CHECK (
  (`importe` = 1 AND `operationId` IS NULL) OR (`importe` = 0 AND `operationId` IS NOT NULL)
);
