const express = require('express');
const movimientosController = require('../controllers/movimientos.controller');
const { requireAuth } = require('../middlewares/auth.middleware');
const { validateIdParam } = require('../middlewares/validate.middleware');

const router = express.Router();

router.get('/', movimientosController.list);
router.get('/:id', validateIdParam, movimientosController.getById);
router.post('/', requireAuth, movimientosController.create);
router.put('/:id', requireAuth, validateIdParam, movimientosController.update);
router.delete('/:id', requireAuth, validateIdParam, movimientosController.remove);

module.exports = router;
