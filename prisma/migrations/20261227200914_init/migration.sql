-- CreateTable
CREATE TABLE `Parametres` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `nomEglise` VARCHAR(160) NOT NULL DEFAULT 'FJKM Fiaram Toamasina',
    `sousTitre` VARCHAR(200) NULL,
    `logo` MEDIUMBLOB NULL,
    `logoMime` VARCHAR(40) NULL,
    `couleurPrimaire` VARCHAR(7) NOT NULL DEFAULT '#1F4E9E',
    `couleurBandeau` VARCHAR(7) NOT NULL DEFAULT '#12306B',
    `piedTicket` VARCHAR(200) NULL,
    `modifieAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Verrou` (
    `cle` VARCHAR(40) NOT NULL,

    PRIMARY KEY (`cle`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Utilisateur` (
    `id` VARCHAR(191) NOT NULL,
    `nom` VARCHAR(120) NOT NULL,
    `email` VARCHAR(190) NULL,
    `telephone` VARCHAR(20) NULL,
    `motDePasseHash` VARCHAR(255) NOT NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `langue` VARCHAR(2) NOT NULL DEFAULT 'fr',
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `derniereConnexionAt` DATETIME(3) NULL,

    UNIQUE INDEX `Utilisateur_email_key`(`email`),
    UNIQUE INDEX `Utilisateur_telephone_key`(`telephone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UtilisateurRole` (
    `utilisateurId` VARCHAR(191) NOT NULL,
    `role` ENUM('ADMIN', 'TRESORIER', 'RESPONSABLE_BILLETTERIE', 'LECTURE_SEULE') NOT NULL,

    PRIMARY KEY (`utilisateurId`, `role`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Session` (
    `id` CHAR(64) NOT NULL,
    `utilisateurId` VARCHAR(191) NOT NULL,
    `expireAt` DATETIME(3) NOT NULL,
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `vuAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ip` VARCHAR(64) NULL,
    `userAgent` VARCHAR(255) NULL,

    INDEX `Session_utilisateurId_idx`(`utilisateurId`),
    INDEX `Session_expireAt_idx`(`expireAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ResetToken` (
    `id` CHAR(64) NOT NULL,
    `utilisateurId` VARCHAR(191) NOT NULL,
    `expireAt` DATETIME(3) NOT NULL,
    `utiliseAt` DATETIME(3) NULL,
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ResetToken_utilisateurId_idx`(`utilisateurId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TentativeConnexion` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cle` VARCHAR(200) NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `succes` BOOLEAN NOT NULL,

    INDEX `TentativeConnexion_cle_at_idx`(`cle`, `at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Sampana` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `libelle` VARCHAR(80) NOT NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `ordre` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `Sampana_libelle_key`(`libelle`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Personne` (
    `id` VARCHAR(191) NOT NULL,
    `nom` VARCHAR(160) NOT NULL,
    `telephone` VARCHAR(20) NULL,
    `fivorimbavaka` VARCHAR(120) NULL,
    `andraikitra` VARCHAR(120) NULL,
    `olomBoahosotra` BOOLEAN NOT NULL DEFAULT false,
    `autresInfos` TEXT NULL,
    `photo` MEDIUMBLOB NULL,
    `photoMime` VARCHAR(40) NULL,
    `archiveeAt` DATETIME(3) NULL,
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `modifieAt` DATETIME(3) NOT NULL,

    INDEX `Personne_nom_idx`(`nom`),
    INDEX `Personne_telephone_idx`(`telephone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PersonneSampana` (
    `personneId` VARCHAR(191) NOT NULL,
    `sampanaId` INTEGER NOT NULL,

    PRIMARY KEY (`personneId`, `sampanaId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Motif` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `libelle` VARCHAR(160) NOT NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Motif_libelle_key`(`libelle`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Operation` (
    `id` VARCHAR(191) NOT NULL,
    `numero` INTEGER NOT NULL AUTO_INCREMENT,
    `date` DATE NOT NULL,
    `type` ENUM('E', 'D') NOT NULL,
    `montant` INTEGER NOT NULL,
    `motifId` INTEGER NOT NULL,
    `personneId` VARCHAR(191) NULL,
    `fanamarinana` VARCHAR(500) NULL,
    `origine` ENUM('SAISIE', 'VERSEMENT_BILLETTERIE', 'IMPORT') NOT NULL DEFAULT 'SAISIE',
    `annuleeAt` DATETIME(3) NULL,
    `annuleeParId` VARCHAR(191) NULL,
    `motifAnnulation` VARCHAR(300) NULL,
    `creeParId` VARCHAR(191) NOT NULL,
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Operation_numero_key`(`numero`),
    INDEX `Operation_date_numero_idx`(`date`, `numero`),
    INDEX `Operation_motifId_idx`(`motifId`),
    INDEX `Operation_personneId_idx`(`personneId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Signature` (
    `id` VARCHAR(191) NOT NULL,
    `operationId` VARCHAR(191) NOT NULL,
    `nomSignataire` VARCHAR(160) NOT NULL,
    `image` MEDIUMBLOB NOT NULL,
    `signeeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Signature_operationId_key`(`operationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Evenement` (
    `id` VARCHAR(191) NOT NULL,
    `libelle` VARCHAR(160) NOT NULL,
    `date` DATE NOT NULL,
    `archiveAt` DATETIME(3) NULL,
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creeParId` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TypeBillet` (
    `id` VARCHAR(191) NOT NULL,
    `evenementId` VARCHAR(191) NOT NULL,
    `libelle` VARCHAR(80) NULL,
    `prix` INTEGER NOT NULL,
    `quantite` INTEGER NOT NULL,
    `numeroDebut` INTEGER NOT NULL,
    `numeroFin` INTEGER NOT NULL,
    `ordre` INTEGER NOT NULL DEFAULT 0,

    INDEX `TypeBillet_evenementId_idx`(`evenementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Billet` (
    `id` VARCHAR(191) NOT NULL,
    `evenementId` VARCHAR(191) NOT NULL,
    `typeId` VARCHAR(191) NOT NULL,
    `numero` INTEGER NOT NULL,
    `statut` ENUM('DISPONIBLE', 'RESERVE', 'PAYE', 'CONSOMME') NOT NULL DEFAULT 'DISPONIBLE',
    `personneId` VARCHAR(191) NULL,
    `attribueAt` DATETIME(3) NULL,
    `attribueParId` VARCHAR(191) NULL,
    `payeAt` DATETIME(3) NULL,
    `payeParId` VARCHAR(191) NULL,
    `montantPaye` INTEGER NULL,
    `consommeAt` DATETIME(3) NULL,
    `consommeParId` VARCHAR(191) NULL,
    `versementId` VARCHAR(191) NULL,

    INDEX `Billet_evenementId_statut_numero_idx`(`evenementId`, `statut`, `numero`),
    INDEX `Billet_personneId_idx`(`personneId`),
    INDEX `Billet_versementId_idx`(`versementId`),
    UNIQUE INDEX `Billet_evenementId_numero_key`(`evenementId`, `numero`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Versement` (
    `id` VARCHAR(191) NOT NULL,
    `evenementId` VARCHAR(191) NOT NULL,
    `operationId` VARCHAR(191) NOT NULL,
    `montant` INTEGER NOT NULL,
    `nbBillets` INTEGER NOT NULL,
    `creeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `creeParId` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `Versement_operationId_key`(`operationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ImpressionTicket` (
    `id` VARCHAR(191) NOT NULL,
    `billetId` VARCHAR(191) NOT NULL,
    `duplicata` BOOLEAN NOT NULL,
    `imprimeAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `parId` VARCHAR(191) NOT NULL,

    INDEX `ImpressionTicket_billetId_idx`(`billetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `JournalAudit` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `utilisateurId` VARCHAR(191) NULL,
    `action` VARCHAR(80) NOT NULL,
    `entite` VARCHAR(40) NOT NULL,
    `entiteId` VARCHAR(40) NULL,
    `avant` JSON NULL,
    `apres` JSON NULL,
    `ip` VARCHAR(64) NULL,

    INDEX `JournalAudit_at_idx`(`at`),
    INDEX `JournalAudit_entite_entiteId_idx`(`entite`, `entiteId`),
    INDEX `JournalAudit_utilisateurId_idx`(`utilisateurId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `UtilisateurRole` ADD CONSTRAINT `UtilisateurRole_utilisateurId_fkey` FOREIGN KEY (`utilisateurId`) REFERENCES `Utilisateur`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Session` ADD CONSTRAINT `Session_utilisateurId_fkey` FOREIGN KEY (`utilisateurId`) REFERENCES `Utilisateur`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ResetToken` ADD CONSTRAINT `ResetToken_utilisateurId_fkey` FOREIGN KEY (`utilisateurId`) REFERENCES `Utilisateur`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PersonneSampana` ADD CONSTRAINT `PersonneSampana_personneId_fkey` FOREIGN KEY (`personneId`) REFERENCES `Personne`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PersonneSampana` ADD CONSTRAINT `PersonneSampana_sampanaId_fkey` FOREIGN KEY (`sampanaId`) REFERENCES `Sampana`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Operation` ADD CONSTRAINT `Operation_motifId_fkey` FOREIGN KEY (`motifId`) REFERENCES `Motif`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Operation` ADD CONSTRAINT `Operation_personneId_fkey` FOREIGN KEY (`personneId`) REFERENCES `Personne`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Signature` ADD CONSTRAINT `Signature_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `Operation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TypeBillet` ADD CONSTRAINT `TypeBillet_evenementId_fkey` FOREIGN KEY (`evenementId`) REFERENCES `Evenement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Billet` ADD CONSTRAINT `Billet_evenementId_fkey` FOREIGN KEY (`evenementId`) REFERENCES `Evenement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Billet` ADD CONSTRAINT `Billet_typeId_fkey` FOREIGN KEY (`typeId`) REFERENCES `TypeBillet`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Billet` ADD CONSTRAINT `Billet_personneId_fkey` FOREIGN KEY (`personneId`) REFERENCES `Personne`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Billet` ADD CONSTRAINT `Billet_versementId_fkey` FOREIGN KEY (`versementId`) REFERENCES `Versement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Versement` ADD CONSTRAINT `Versement_evenementId_fkey` FOREIGN KEY (`evenementId`) REFERENCES `Evenement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Versement` ADD CONSTRAINT `Versement_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `Operation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ImpressionTicket` ADD CONSTRAINT `ImpressionTicket_billetId_fkey` FOREIGN KEY (`billetId`) REFERENCES `Billet`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JournalAudit` ADD CONSTRAINT `JournalAudit_utilisateurId_fkey` FOREIGN KEY (`utilisateurId`) REFERENCES `Utilisateur`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
-- ─────
-- ───── Contraintes métier (garde-fous en base, en plus des services) ─────
ALTER TABLE `Utilisateur` ADD CONSTRAINT `chk_utilisateur_identifiant` CHECK (`email` IS NOT NULL OR `telephone` IS NOT NULL);
ALTER TABLE `Operation` ADD CONSTRAINT `chk_operation_montant` CHECK (`montant` > 0 AND `montant` <= 1000000000);
ALTER TABLE `Operation` ADD CONSTRAINT `chk_operation_annulation` CHECK ((`annuleeAt` IS NULL) = (`motifAnnulation` IS NULL));
ALTER TABLE `TypeBillet` ADD CONSTRAINT `chk_typebillet` CHECK (`prix` > 0 AND `quantite` > 0 AND `numeroFin` = `numeroDebut` + `quantite` - 1);
ALTER TABLE `Billet` ADD CONSTRAINT `chk_billet_statut` CHECK (
  (`statut` = 'DISPONIBLE' AND `personneId` IS NULL AND `payeAt` IS NULL AND `consommeAt` IS NULL) OR
  (`statut` = 'RESERVE' AND `personneId` IS NOT NULL AND `payeAt` IS NULL AND `consommeAt` IS NULL) OR
  (`statut` = 'PAYE' AND `personneId` IS NOT NULL AND `payeAt` IS NOT NULL AND `consommeAt` IS NULL) OR
  (`statut` = 'CONSOMME' AND `personneId` IS NOT NULL AND `payeAt` IS NOT NULL AND `consommeAt` IS NOT NULL)
);
ALTER TABLE `Versement` ADD CONSTRAINT `chk_versement_montant` CHECK (`montant` > 0);

-- ───── Journal d'audit en ajout seul ─────
CREATE TRIGGER `journal_audit_no_update` BEFORE UPDATE ON `JournalAudit`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'JournalAudit est en ajout seul';

CREATE TRIGGER `journal_audit_no_delete` BEFORE DELETE ON `JournalAudit`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'JournalAudit est en ajout seul';

-- ───── Données de référence ─────
INSERT INTO `Parametres` (`id`, `nomEglise`, `couleurPrimaire`, `couleurBandeau`, `modifieAt`) VALUES (1, 'FJKM Fiaram Toamasina', '#1F4E9E', '#12306B', NOW(3));
INSERT INTO `Verrou` (`cle`) VALUES ('caisse'), ('billetterie');
INSERT INTO `Sampana` (`libelle`, `ordre`) VALUES ('Tanora', 1), ('Dorkasy', 2), ('FDL', 3);
