const express = require('express');
const proveedoresController = require('../controllers/proveedores.controller');
const { requireAuth } = require('../middlewares/auth.middleware');
const { validateIdParam } = require('../middlewares/validate.middleware');

const router = express.Router();

router.get('/', proveedoresController.list);
router.get('/:id', validateIdParam, proveedoresController.getById);
router.post('/', requireAuth, proveedoresController.create);
router.put('/:id', requireAuth, validateIdParam, proveedoresController.update);
router.delete('/:id', requireAuth, validateIdParam, proveedoresController.remove);

module.exports = router;
