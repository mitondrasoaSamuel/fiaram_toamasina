-- DropForeignKey
ALTER TABLE `Versement` DROP FOREIGN KEY `Versement_operationId_fkey`;

-- AlterTable
ALTER TABLE `Versement` ADD COLUMN `importe` BOOLEAN NOT NULL DEFAULT false,
    MODIFY `operationId` VARCHAR(191) NULL;

-- AddForeignKey
ALTER TABLE `Versement` ADD CONSTRAINT `Versement_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `Operation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
