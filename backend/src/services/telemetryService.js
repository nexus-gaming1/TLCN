const defaultDb = require('../models');
const { ComputerStatus } = require('../constants/enums');




class TelemetryService {
  constructor(models = defaultDb) {
    this.models = models;
  }
}