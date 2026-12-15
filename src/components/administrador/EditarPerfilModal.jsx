import React, { useEffect, useState } from 'react';
import axios from 'axios';

import endPoints from '@services/api';
import { actualizarUsuario } from '@services/api/usuarios';
import { setStoredUser } from 'utils/session';
import { guardarMiFirma, obtenerMiFirma } from '@services/api/firmas';

const EMPTY_PASSWORD_STATE = {
    oldPassword: '',
    newPassword: '',
    repeatPassword: '',
};

export default function EditarPerfilModal({ open, onClose, user, setAlert, onUserUpdated }) {
    const [formValues, setFormValues] = useState({
        username: '',
        email: '',
        nombre: '',
        apellido: '',
        tel: '',
        cargo: '',
        cedula: '',
    });
    const [passwordValues, setPasswordValues] = useState(EMPTY_PASSWORD_STATE);
    const [showPasswordForm, setShowPasswordForm] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);
    // Firma del usuario (imagen) que se usa en formatos como la factura proforma.
    const [firma, setFirma] = useState(null);
    const [savingFirma, setSavingFirma] = useState(false);

    useEffect(() => {
        if (!open) return;
        obtenerMiFirma()
            .then((d) => {
                setFirma(d.firma || null);
                setFormValues((prev) => ({ ...prev, cargo: d.cargo || '', cedula: d.cedula || '' }));
            })
            .catch(() => setFirma(null));
    }, [open]);

    useEffect(() => {
        if (!open || !user) {
            return;
        }

        setFormValues({
            username: user.username || '',
            email: user.email || '',
            nombre: user.nombre || '',
            apellido: user.apellido || '',
            tel: user.tel || '',
            cargo: '',
            cedula: '',
        });
        setPasswordValues(EMPTY_PASSWORD_STATE);
        setShowPasswordForm(false);
    }, [open, user]);

    if (!open) {
        return null;
    }

    const handleProfileChange = ({ target }) => {
        const { name, value } = target;
        setFormValues((prev) => ({ ...prev, [name]: value }));
    };

    const handlePasswordChange = ({ target }) => {
        const { name, value } = target;
        setPasswordValues((prev) => ({ ...prev, [name]: value }));
    };

    const handleProfileSubmit = async (event) => {
        event.preventDefault();

        try {
            setSavingProfile(true);
            await actualizarUsuario(user.username, {
                email: formValues.email,
                nombre: formValues.nombre,
                apellido: formValues.apellido,
                tel: formValues.tel,
                cargo: formValues.cargo.trim(),
                cedula: formValues.cedula.trim(),
            });

            const updatedUser = {
                ...user,
                email: formValues.email,
                nombre: formValues.nombre,
                apellido: formValues.apellido,
                tel: formValues.tel,
            };

            setStoredUser(updatedUser);
            if (onUserUpdated) {
                onUserUpdated(updatedUser);
            }

            if (setAlert) {
                setAlert({
                    active: true,
                    mensaje: 'El perfil se actualizo correctamente',
                    color: 'success',
                    autoClose: true
                });
            }

            window.alert('Perfil actualizado correctamente.');
            onClose(false);
        } catch (error) {
            console.error('Error actualizando perfil:', error);
            window.alert('No fue posible actualizar el perfil.');
        } finally {
            setSavingProfile(false);
        }
    };

    const handleFirmaFile = (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        if (!['image/png', 'image/jpeg'].includes(file.type)) {
            window.alert('La firma debe ser una imagen PNG o JPG.');
            return;
        }
        if (file.size > 1.5 * 1024 * 1024) {
            window.alert('La imagen es muy grande (máximo 1,5 MB).');
            return;
        }
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                setSavingFirma(true);
                await guardarMiFirma(reader.result);
                setFirma(reader.result);
            } catch (error) {
                console.error('Error guardando firma:', error);
                window.alert('No fue posible guardar la firma.');
            } finally {
                setSavingFirma(false);
            }
        };
        reader.readAsDataURL(file);
    };

    const handleQuitarFirma = async () => {
        if (!window.confirm('¿Quitar tu firma?')) return;
        try {
            setSavingFirma(true);
            await guardarMiFirma(null);
            setFirma(null);
        } catch (error) {
            console.error('Error quitando firma:', error);
            window.alert('No fue posible quitar la firma.');
        } finally {
            setSavingFirma(false);
        }
    };

    const handlePasswordSubmit = async () => {
        const { oldPassword, newPassword, repeatPassword } = passwordValues;

        if (!oldPassword || !newPassword || !repeatPassword) {
            window.alert('Debes completar todos los campos de contraseña.');
            return;
        }

        if (newPassword !== repeatPassword) {
            window.alert('Las contraseñas nuevas deben coincidir.');
            return;
        }

        if (oldPassword === newPassword) {
            window.alert('La nueva contraseña debe ser diferente a la actual.');
            return;
        }

        try {
            setSavingPassword(true);
            await axios.post(endPoints.auth.login, {
                username: user.username,
                password: oldPassword
            });

            await actualizarUsuario(user.username, { password: newPassword });
            setPasswordValues(EMPTY_PASSWORD_STATE);
            setShowPasswordForm(false);
            window.alert('La contraseña se actualizo correctamente.');
        } catch (error) {
            console.error('Error cambiando contraseña:', error);
            window.alert('La contraseña actual es incorrecta o no fue posible actualizarla.');
        } finally {
            setSavingPassword(false);
        }
    };

    return (
        <>
            <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
                <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" role="document">
                    <div className="modal-content border-0 shadow">
                        <div className="modal-header">
                            <div>
                                <h5 className="modal-title mb-1">Mi perfil</h5>
                                <div className="small text-muted">
                                    Actualiza tu información personal y, si lo necesitas, cambia tu contraseña.
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn-close"
                                onClick={() => onClose(false)}
                                aria-label="Cerrar"
                            />
                        </div>

                        <form onSubmit={handleProfileSubmit}>
                            <div className="modal-body perfil-modal">
                                <div className="row g-4">
                                    <div className="col-12 col-lg-7">
                                        <div className="perfil-seccion">Datos personales</div>
                                        <div className="row g-2">
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="profile-username" className="form-label small text-muted mb-1">Usuario</label>
                                            <input id="profile-username" name="username" type="text" className="form-control form-control-sm" value={formValues.username} disabled />
                                        </div>
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="profile-email" className="form-label small text-muted mb-1">Correo</label>
                                            <input id="profile-email" name="email" type="email" className="form-control form-control-sm" value={formValues.email} onChange={handleProfileChange} required />
                                        </div>
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="profile-nombre" className="form-label small text-muted mb-1">Nombre</label>
                                            <input id="profile-nombre" name="nombre" type="text" className="form-control form-control-sm" value={formValues.nombre} onChange={handleProfileChange} required />
                                        </div>
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="profile-apellido" className="form-label small text-muted mb-1">Apellido</label>
                                            <input id="profile-apellido" name="apellido" type="text" className="form-control form-control-sm" value={formValues.apellido} onChange={handleProfileChange} required />
                                        </div>
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="profile-tel" className="form-label small text-muted mb-1">Teléfono</label>
                                            <input id="profile-tel" name="tel" type="text" className="form-control form-control-sm" value={formValues.tel} onChange={handleProfileChange} required />
                                        </div>
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="profile-cargo" className="form-label small text-muted mb-1">Cargo</label>
                                            <input id="profile-cargo" name="cargo" type="text" className="form-control form-control-sm" value={formValues.cargo} onChange={handleProfileChange} />
                                        </div>
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="profile-cedula" className="form-label small text-muted mb-1">Cédula</label>
                                            <input id="profile-cedula" name="cedula" type="text" className="form-control form-control-sm" value={formValues.cedula} onChange={handleProfileChange} />
                                        </div>
                                        </div>
                                    </div>

                                    <div className="col-12 col-lg-5">
                                        <div className="perfil-seccion">Mi firma</div>
                                        <label className={`perfil-firma ${savingFirma ? 'opacity-50' : ''}`} title={firma ? 'Cambiar firma' : 'Cargar firma'}>
                                            {firma
                                                ? <img src={firma} alt="Mi firma" /* eslint-disable-line @next/next/no-img-element */ />
                                                : (
                                                    <span className="text-center small text-muted">
                                                        <span className="d-block fs-4 lh-1 mb-1">＋</span>
                                                        Haz clic para cargar tu firma
                                                    </span>
                                                )}
                                            <input type="file" accept="image/png,image/jpeg" hidden onChange={handleFirmaFile} disabled={savingFirma} />
                                        </label>
                                        <div className="d-flex justify-content-between align-items-center mt-1">
                                            <span className="small text-muted">{savingFirma ? 'Guardando…' : 'PNG o JPG, fondo blanco o transparente.'}</span>
                                            {firma && (
                                                <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={handleQuitarFirma} disabled={savingFirma}>
                                                    Quitar
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {showPasswordForm && (
                                    <div className="mt-4">
                                        <div className="perfil-seccion">Cambiar contraseña</div>
                                        <div className="row g-2">
                                        <div className="col-12 col-md-4">
                                            <label htmlFor="old-password" className="form-label small text-muted mb-1">Contraseña actual</label>
                                            <input id="old-password" name="oldPassword" type="password" className="form-control form-control-sm" value={passwordValues.oldPassword} onChange={handlePasswordChange} />
                                        </div>
                                        <div className="col-12 col-md-4">
                                            <label htmlFor="new-password" className="form-label small text-muted mb-1">Nueva contraseña</label>
                                            <input id="new-password" name="newPassword" type="password" className="form-control form-control-sm" value={passwordValues.newPassword} onChange={handlePasswordChange} />
                                        </div>
                                        <div className="col-12 col-md-4">
                                            <label htmlFor="repeat-password" className="form-label small text-muted mb-1">Repite la nueva contraseña</label>
                                            <input id="repeat-password" name="repeatPassword" type="password" className="form-control form-control-sm" value={passwordValues.repeatPassword} onChange={handlePasswordChange} />
                                        </div>
                                        </div>
                                        <div className="d-flex justify-content-end mt-2">
                                            <button type="button" className="btn btn-warning btn-sm px-3" onClick={handlePasswordSubmit} disabled={savingPassword}>
                                                {savingPassword ? 'Actualizando...' : 'Actualizar contraseña'}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="modal-footer justify-content-between">
                                <button
                                    type="button"
                                    className={`btn btn-sm ${showPasswordForm ? 'btn-outline-secondary' : 'btn-warning'}`}
                                    onClick={() => {
                                        setShowPasswordForm((prev) => !prev);
                                        setPasswordValues(EMPTY_PASSWORD_STATE);
                                    }}
                                >
                                    {showPasswordForm ? 'Cancelar cambio de contraseña' : 'Cambiar contraseña'}
                                </button>
                                <div className="d-flex gap-2">
                                    <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => onClose(false)}>Cerrar</button>
                                    <button type="submit" className="btn btn-success btn-sm px-4" disabled={savingProfile}>
                                        {savingProfile ? 'Guardando...' : 'Guardar perfil'}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
            <style>{`
                .perfil-modal .perfil-seccion { font-size: .75rem; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #6c757d; border-bottom: 1px solid #e9ecef; padding-bottom: .35rem; margin-bottom: .75rem; }
                .perfil-modal .perfil-firma { display: flex; align-items: center; justify-content: center; width: 100%; height: 150px; border: 1px dashed #adb5bd; background: #fff; cursor: pointer; margin: 0; padding: .5rem; }
                .perfil-modal .perfil-firma:hover { border-color: #198754; }
                .perfil-modal .perfil-firma img { max-width: 100%; max-height: 100%; object-fit: contain; }
            `}</style>
            <div className="modal-backdrop fade show" />
        </>
    );
}
