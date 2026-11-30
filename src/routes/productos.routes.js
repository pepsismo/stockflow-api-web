const express = require('express');
const productosController = require('../controllers/productos.controller');
const { requireAuth } = require('../middlewares/auth.middleware');
const { validateIdParam } = require('../middlewares/validate.middleware');

const router = express.Router();

router.get('/', productosController.list);
router.get('/:id', validateIdParam, productosController.getById);
router.post('/', requireAuth, productosController.create);
router.put('/:id', requireAuth, validateIdParam, productosController.update);
router.delete('/:id', requireAuth, validateIdParam, productosController.remove);

module.exports = router;
