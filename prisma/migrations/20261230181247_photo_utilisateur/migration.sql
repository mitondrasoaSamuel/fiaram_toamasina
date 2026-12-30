-- AlterTable
ALTER TABLE `Utilisateur` ADD COLUMN `photoModifieeAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `PhotoUtilisateur` (
    `utilisateurId` VARCHAR(191) NOT NULL,
    `image` MEDIUMBLOB NOT NULL,
    `mime` VARCHAR(40) NOT NULL,

    PRIMARY KEY (`utilisateurId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `PhotoUtilisateur` ADD CONSTRAINT `PhotoUtilisateur_utilisateurId_fkey` FOREIGN KEY (`utilisateurId`) REFERENCES `Utilisateur`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
