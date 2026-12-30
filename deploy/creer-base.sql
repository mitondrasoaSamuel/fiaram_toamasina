-- À exécuter une fois dans le MySQL existant (en root), en remplaçant le mot de passe :
--   docker exec -i <conteneur-mysql> mysql -uroot -p < deploy/creer-base.sql
CREATE DATABASE IF NOT EXISTS fiaram_toamasina CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'fiaram'@'%' IDENTIFIED BY 'REMPLACER-PAR-LE-MOT-DE-PASSE-DE-.env.vps';
GRANT ALL PRIVILEGES ON fiaram_toamasina.* TO 'fiaram'@'%';
FLUSH PRIVILEGES;
