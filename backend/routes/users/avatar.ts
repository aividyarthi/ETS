import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import express, { type Request, type Response } from 'express';
import { signedIn } from '../../auth/express.js';
import { User } from '../../models/index.js';
import { inWrite } from '../../services/context.js';
import { setAvatar } from '../../services/users.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '../../public');
const avatarDir = path.join(publicDir, 'uploads/avatars');
fs.mkdirSync(avatarDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, avatarDir),
    filename: (req, file, cb) => cb(null, `avatar_${req.userId}_${Date.now()}${path.extname(file.originalname)}`),
  }),
  // images only; the error reaches the app's error handler (500), as before
  fileFilter: (_req, file, cb) =>
    file.mimetype.startsWith('image/') ? cb(null, true) : cb(new Error('Only image files are allowed')),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Removes the stored avatar file, only if it lies inside the avatars directory (no path traversal).
function removeAvatarFile(avatarPath: string | null) {
  if (!avatarPath) return;
  const file = path.resolve(path.join(publicDir, avatarPath));
  if (file.startsWith(path.resolve(avatarDir)) && fs.existsSync(file)) fs.unlinkSync(file);
}

const reload = (id: number, attributes: string[]) => User.findByPk(id, { attributes });

const router = express.Router();

// login is checked before multer writes anything to disk
router.post('/avatar', signedIn(false), upload.single('avatar'), async (req: Request, res: Response) => {
  const file = req.file;
  try {
    if (!file) return res.status(400).json({ error: 'No file uploaded' });
    const user = req.user as User;
    removeAvatarFile(user.avatarPath);
    await inWrite(req, (ctx) => setAvatar(ctx, user, `/uploads/avatars/${file.filename}`));
    return res.json({ user: await reload(user.id, ['id', 'email', 'username', 'role', 'avatarPath']) });
  } catch (error) {
    console.error(error);
    if (file) fs.unlinkSync(file.path);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/avatar', signedIn(false), async (req: Request, res: Response) => {
  try {
    const user = req.user as User;
    removeAvatarFile(user.avatarPath);
    await inWrite(req, (ctx) => setAvatar(ctx, user, null));
    return res.json({ user: await reload(user.id, ['id', 'email', 'username', 'role', 'avatarPath', 'locale']) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
