-- Les déclencheurs d'origine gardaient le « ; » final dans leur corps :
-- mysqldump produisait alors une sauvegarde impossible à restaurer.
-- Un bloc BEGIN … END se sauvegarde et se restaure correctement.
DROP TRIGGER IF EXISTS `journal_audit_no_update`;
DROP TRIGGER IF EXISTS `journal_audit_no_delete`;

CREATE TRIGGER `journal_audit_no_update` BEFORE UPDATE ON `JournalAudit`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'JournalAudit est en ajout seul';
END;

CREATE TRIGGER `journal_audit_no_delete` BEFORE DELETE ON `JournalAudit`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'JournalAudit est en ajout seul';
END;
