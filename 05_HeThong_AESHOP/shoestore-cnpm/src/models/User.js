class User {
  constructor(data = {}) {
    this.id = data.id;
    this.email = data.email;
    this.username = data.username;
    this.fullname = data.fullname;
    this.phone = data.phone || '';
    this.address = data.address || '';
    this.province = data.province || '';
    this.district = data.district || '';
    this.ward = data.ward || '';
    this.dob = data.dob || '';
    this.gender = data.gender || '';
    this.emailVerified = Boolean(data.emailVerified ?? data.email_verified);
    this.role = data.role || 'customer';
    this.createdAt = data.createdAt || data.created_at || null;
    this.updatedAt = data.updatedAt || data.updated_at || null;
  }

  fullAddress() {
    return [this.address, this.ward, this.district, this.province].filter(Boolean).join(', ');
  }

  toSessionUser() {
    return this.toJSON();
  }

  toJSON() {
    return {
      id: this.id,
      email: this.email,
      username: this.username,
      fullname: this.fullname,
      phone: this.phone,
      address: this.address,
      province: this.province,
      district: this.district,
      ward: this.ward,
      fullAddress: this.fullAddress(),
      dob: this.dob,
      gender: this.gender,
      emailVerified: this.emailVerified,
      role: this.role,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}

module.exports = User;
