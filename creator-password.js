(() => {
  'use strict';
  const password = 'yoko1224';
  const key='ouenkaAdminSessionV3';
  window.OuenkaCreatorPassword = {
    matches(value){if(value!==password)return false;try{sessionStorage.setItem(key,'1')}catch{}return true},
    unlocked(){try{return sessionStorage.getItem(key)==='1'}catch{return false}},
    credential(){return this.unlocked()?password:''}
  };
})();
