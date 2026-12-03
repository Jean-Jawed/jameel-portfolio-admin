const https = require('https');
const fs = require('fs');
const path = require('path');
const { getStorage, ref, listAll, getDownloadURL } = require('firebase/storage');

/**
 * Télécharge tous les fichiers de Firebase Storage vers dist/images/
 */
async function downloadAllImages(storage, distDir) {
    console.log('📥 Téléchargement des images depuis Firebase Storage...');
    
    const imagesDir = path.join(distDir, 'images');
    fs.mkdirSync(imagesDir, { recursive: true });
    
    const storageRef = ref(storage, 'images');
    await downloadFolder(storage, storageRef, imagesDir);
    
    console.log('✅ Images téléchargées\n');
}

async function downloadFolder(storage, folderRef, localPath) {
    const result = await listAll(folderRef);
    
    // Télécharger les fichiers
    for (const itemRef of result.items) {
        const url = await getDownloadURL(itemRef);
        const filename = itemRef.name;
        const filepath = path.join(localPath, filename);
        
        await downloadFile(url, filepath);
        console.log(`  ✓ ${itemRef.fullPath}`);
    }
    
    // Récursion dans les sous-dossiers
    for (const prefixRef of result.prefixes) {
        const subfolderName = prefixRef.name;
        const subfolderPath = path.join(localPath, subfolderName);
        fs.mkdirSync(subfolderPath, { recursive: true });
        await downloadFolder(storage, prefixRef, subfolderPath);
    }
}

function downloadFile(url, filepath) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(filepath);
        https.get(url, (response) => {
            response.pipe(file);
            file.on('finish', () => {
                file.close();
                resolve();
            });
        }).on('error', (err) => {
            fs.unlink(filepath, () => {});
            reject(err);
        });
    });
}

/**
 * Génère un slug depuis un texte
 */
function generateSlug(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') // Enlever accents
        .replace(/[^\w\s-]/g, '') // Enlever caractères spéciaux
        .replace(/\s+/g, '-') // Espaces → tirets
        .replace(/-+/g, '-') // Tirets multiples → simple
        .trim();
}

/**
 * Réduit le poids des images téléchargées (en place, mêmes noms de fichiers) :
 * 2400 px max sur le plus grand côté, JPEG qualité 80. Les photos d'origine
 * (souvent 4 à 8 Mo) ralentissaient fortement l'affichage du site.
 * En cas d'erreur sur un fichier, l'original est conservé.
 */
async function optimizeImages(distDir) {
    let sharp;
    try {
        sharp = require('sharp');
    } catch (e) {
        console.warn('⚠️  sharp indisponible, images non optimisées');
        return;
    }

    console.log('🗜️  Optimisation des images...');
    const MAX_SIZE = 2400;
    let before = 0;
    let after = 0;

    const files = [];
    (function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (/.(jpe?g|png)$/i.test(entry.name)) files.push(full);
        }
    })(path.join(distDir, 'images'));

    for (const file of files) {
        try {
            const input = fs.readFileSync(file);
            const isPng = /.png$/i.test(file);
            let pipeline = sharp(input)
                .rotate() // applique l'orientation EXIF avant de retirer les métadonnées
                .resize(MAX_SIZE, MAX_SIZE, { fit: 'inside', withoutEnlargement: true });
            pipeline = isPng
                ? pipeline.png({ compressionLevel: 9, palette: true, quality: 85 })
                : pipeline.jpeg({ quality: 80, mozjpeg: true, progressive: true });
            const output = await pipeline.toBuffer();

            before += input.length;
            if (output.length < input.length) {
                fs.writeFileSync(file, output);
                after += output.length;
            } else {
                after += input.length;
            }
        } catch (e) {
            console.warn(`  ⚠️  ${path.basename(file)} non optimisée : ${e.message}`);
        }
    }

    const mb = n => (n / 1024 / 1024).toFixed(1);
    console.log(`✅ ${files.length} images : ${mb(before)} Mo → ${mb(after)} Mo
`);
}

module.exports = { downloadAllImages, optimizeImages, generateSlug };
