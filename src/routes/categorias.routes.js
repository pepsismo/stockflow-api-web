const express = require('express');
const categoriasController = require('../controllers/categorias.controller');
const { requireAuth } = require('../middlewares/auth.middleware');
const { validateIdParam } = require('../middlewares/validate.middleware');

const router = express.Router();

router.get('/', categoriasController.list);
router.get('/:id', validateIdParam, categoriasController.getById);
router.post('/', requireAuth, categoriasController.create);
router.put('/:id', requireAuth, validateIdParam, categoriasController.update);
router.delete('/:id', requireAuth, validateIdParam, categoriasController.remove);

module.exports = router;
