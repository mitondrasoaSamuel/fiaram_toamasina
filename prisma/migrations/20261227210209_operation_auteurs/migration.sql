-- AddForeignKey
ALTER TABLE `Operation` ADD CONSTRAINT `Operation_annuleeParId_fkey` FOREIGN KEY (`annuleeParId`) REFERENCES `Utilisateur`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Operation` ADD CONSTRAINT `Operation_creeParId_fkey` FOREIGN KEY (`creeParId`) REFERENCES `Utilisateur`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
